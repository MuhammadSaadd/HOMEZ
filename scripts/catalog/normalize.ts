import { ExtractedProduct, NormalizedProduct } from "./config";

function cleanText(value: string | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

const BRAND_ONLY_NAMES = new Set(
  [
    "fresh",
    "philips",
    "kenwood",
    "braun",
    "tefal",
    "black+decker",
    "black & decker",
    "black and decker",
    "moulinex",
    "delonghi",
    "bosch",
    "tornado",
    "unionaire",
    "ariston",
    "hoover",
    "samsung",
    "lg",
    "sharp",
    "mienta",
    "zanussi",
    "white whale",
    "فريش",
    "فيليبس",
    "كينوود",
    "براون",
    "تيفال",
    "بلاك اند ديكر",
    "بلاك آند ديكر",
    "مولينكس",
    "ديلونجي",
    "بوش",
    "تورنيدو",
    "يونيون اير",
    "اريستون",
    "هوفر",
    "سامسونج",
    "ال جي",
    "شارب",
    "ميانتا",
    "زانوسي",
  ].map((name) => cleanText(name).toLowerCase()),
);

export function getNameAuditReason(name: string, brand?: string): string | undefined {
  const cleanName = cleanText(name);
  const lowerName = cleanName.toLowerCase();
  const cleanBrand = cleanText(brand).toLowerCase();

  if (!cleanName) return "missing product name";
  if (cleanName.length < 8) return "product name shorter than 8 characters";
  if (BRAND_ONLY_NAMES.has(lowerName)) return "product name is brand only";
  if (cleanBrand && lowerName === cleanBrand) return "product name matches brand only";
  if (/^[\u0600-\u06ff\s]+$/.test(cleanName) && BRAND_ONLY_NAMES.has(lowerName)) {
    return "Arabic brand-only product name";
  }
  return undefined;
}

function toTitleCase(value: string): string {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function inferBrand(name: string, fallback: string | undefined): string {
  const explicit = cleanText(fallback);
  if (explicit) return explicit;
  const first = cleanText(name).split(" ")[0] || "";
  return first.length > 1 ? toTitleCase(first) : "";
}

function inferModel(name: string, fallback: string | undefined): string {
  const explicit = cleanText(fallback);
  if (explicit) return explicit;
  const match = name.match(/\b([A-Z]{1,5}[- ]?[0-9][A-Z0-9-]{1,})\b/i);
  return match ? match[1].toUpperCase().replace(/\s+/g, "-") : "";
}

function normalizePrice(value: string | undefined): string {
  const numeric = cleanText(value).replace(/[^0-9.]/g, "");
  return numeric || "";
}

export function normalizeProduct(product: ExtractedProduct): NormalizedProduct {
  const name = cleanText(product.name);
  return {
    name,
    brand: inferBrand(name, product.brand),
    model: inferModel(name, product.model),
    category: cleanText(product.category),
    subcategory: cleanText(product.subcategory),
    price: normalizePrice(product.price),
    market_price: normalizePrice(product.price),
    price_strategy: "single_source",
    pricing_warning: false,
    stock: 10,
    image: "",
    image_status: "missing",
    image_quality: "",
    image_rejection_reason: "",
    description: cleanText(product.description || name),
    is_active: false,
    is_featured: false,
    is_offer: false,
    needs_review: true,
    reference_url: product.reference_url,
    reference_source: cleanText(product.source) || "B.TECH",
    image_source_url: cleanText(product.image_source_url),
    original_ehab_image_url: cleanText(product.source) === "Ehab Center" ? cleanText(product.image_source_url) : undefined,
    original_modyhan_image_url: cleanText(product.source) === "Modyhan" ? cleanText(product.image_source_url) : undefined,
    final_image_source: "",
    image_replacement_needed: ["Ehab Center", "Modyhan"].includes(cleanText(product.source)),
    name_audit_reason: getNameAuditReason(name, product.brand) || product.name_audit_reason,
    price_references: [
      {
        source: cleanText(product.source) || "B.TECH",
        price: normalizePrice(product.price),
        url: product.reference_url,
      },
    ],
    all_reference_urls: [product.reference_url],
  };
}

export function dedupeNormalized(products: NormalizedProduct[]): NormalizedProduct[] {
  const seen = new Set<string>();
  return products.filter((product) => {
    const key = `${product.name.toLowerCase()}|${product.subcategory.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
