import fs from "node:fs/promises";
import path from "node:path";
import { AUDIT_DIR, AuditRecord, BAD_IMAGE_TERMS, IMAGE_DELAY_MS, IMAGES_DIR, NormalizedProduct, USER_AGENT, sleep } from "./config";

type ImageResult = {
  ok: boolean;
  imagePath?: string;
  reason?: string;
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function hasBadImageTerm(url: string): string | null {
  const lower = decodeURIComponent(url).toLowerCase();
  const term = BAD_IMAGE_TERMS.find((item) => lower.includes(item));
  return term ? `bad image term: ${term}` : null;
}

function looksLikeImage(contentType: string, url: string): boolean {
  return contentType.startsWith("image/") || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url);
}

async function convertToWebp(buffer: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default;
    const metadata = await sharp(buffer).metadata();
    if (!metadata.width || !metadata.height) throw new Error("missing dimensions");
    if (metadata.width < 250 || metadata.height < 250) throw new Error("image too small");
    const ratio = metadata.width / metadata.height;
    if (ratio > 2.2 || ratio < 0.45) throw new Error("banner-like aspect ratio");
    return sharp(buffer).webp({ quality: 86 }).toBuffer();
  } catch (error) {
    const message = error instanceof Error ? error.message : "image conversion failed";
    throw new Error(message);
  }
}

export async function downloadProductImage(product: NormalizedProduct): Promise<ImageResult> {
  if (!product.image_source_url) return { ok: false, reason: "missing image url" };
  if (product.reference_source === "Ehab Center" || product.image_source_url.includes("ehabcenter.com")) {
    return { ok: false, reason: "ehab_source_image_rejected_watermark_risk" };
  }
  if (product.reference_source === "Modyhan" || product.image_source_url.includes("modyhan.com")) {
    return { ok: false, reason: "modyhan_watermark" };
  }

  const badTerm = hasBadImageTerm(product.image_source_url);
  if (badTerm) return { ok: false, reason: badTerm };

  const subcategory = slugify(product.subcategory) || "uncategorized";
  const filename = `${slugify(product.name) || "product"}.webp`;
  const outputDir = path.join(IMAGES_DIR, subcategory);
  const outputPath = path.join(outputDir, filename);
  try {
    await fs.access(outputPath);
    return {
      ok: true,
      imagePath: `/product-images/${subcategory}/${filename}`,
    };
  } catch {
    // No existing clean local image; fetch and validate the source image.
  }

  await sleep(IMAGE_DELAY_MS);

  try {
    const response = await fetch(product.image_source_url, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        referer: product.reference_url,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { ok: false, reason: `image HTTP ${response.status}` };

    const contentType = response.headers.get("content-type") || "";
    if (!looksLikeImage(contentType, product.image_source_url)) {
      return { ok: false, reason: `not an image: ${contentType || "unknown content type"}` };
    }

    const source = Buffer.from(await response.arrayBuffer());
    if (source.length < 8_000) return { ok: false, reason: "image file too small" };

    const webp = await convertToWebp(source);
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(outputPath, webp);

    return {
      ok: true,
      imagePath: `/product-images/${subcategory}/${filename}`,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "image download failed",
    };
  }
}

export async function writeAudit(records: AuditRecord[]) {
  await fs.writeFile(path.join(AUDIT_DIR, "image_audit.json"), JSON.stringify(records, null, 2));
  const csv = ["status,source,name,url,imageSourceUrl,imagePath,reason,originalEhabImageUrl,originalModyhanImageUrl,finalImageSource,imageReplacementNeeded"]
    .concat(
      records.map((record) =>
        [
          record.status,
          record.source,
          record.name,
          record.url,
          record.imageSourceUrl,
          record.imagePath,
          record.reason,
          record.originalEhabImageUrl,
          record.originalModyhanImageUrl,
          record.finalImageSource,
          record.imageReplacementNeeded,
        ]
          .map((value) => `"${String(value || "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    )
    .join("\n");
  await fs.writeFile(path.join(AUDIT_DIR, "image_audit.csv"), `${csv}\n`);
}
