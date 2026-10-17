import fs from "node:fs/promises";
import path from "node:path";
import { CheerioAPI, load } from "cheerio";
import {
  CatalogInput,
  ExtractedProduct,
  ALLOWED_CATEGORIES,
  FAILED_PAGES_DIR,
  FULL_CATALOG_MODE,
  PRODUCT_CARD_SELECTORS,
  RAW_DIR,
  REQUEST_DELAY_MS,
  USER_AGENT,
  sleep,
} from "./config";
import { getNameAuditReason } from "./normalize";

function sourceName(input: CatalogInput): string {
  return input.source || (input.url.includes("btech.com") ? "B.TECH" : new URL(input.url).hostname);
}

function absoluteUrl(value: string | undefined, baseUrl: string): string {
  if (!value) return "";
  try {
    return new URL(value, baseUrl).toString();
  } catch {
    return "";
  }
}

function cleanText(value: string | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

function isAllowedScope(category: string, subcategory: string): boolean {
  const allowed = ALLOWED_CATEGORIES[category];
  return Boolean(allowed?.includes(subcategory));
}

function inferSubcategoryFromText(value: string, fallback: string): string {
  const normalized = cleanText(value).toLowerCase();
  if (/فلتر|filter|filters/.test(normalized)) return "Filters";
  if (/خرطوش|كارتردج|cartridge|cartridges/.test(normalized)) return "Cartridges";
  if (/ملحق|اكسسوار|accessor/.test(normalized)) return "Accessories";
  if (/attachment|attachments|اداة|أداة/.test(normalized)) return "Attachments";
  if (/clean|تنظيف|فرشاة/.test(normalized)) return "Cleaning Tools";
  if (/قطعة|بديل|replacement|spare|part|parts/.test(normalized)) return "Replacement Parts";
  for (const subcategories of Object.values(ALLOWED_CATEGORIES)) {
    for (const subcategory of subcategories) {
      const needle = subcategory.toLowerCase();
      if (normalized === needle || normalized.includes(needle) || needle.includes(normalized)) return subcategory;
    }
  }
  return fallback;
}

function inferCategoryForSubcategory(fallbackCategory: string, subcategory: string): string {
  for (const entry of Object.entries(ALLOWED_CATEGORIES)) {
    if (entry[1].includes(subcategory)) return entry[0];
  }
  return fallbackCategory;
}

function parsePrice(value: string | undefined): string {
  const text = cleanText(value);
  const matches = text.match(/[0-9][0-9,.]*/g);
  if (!matches?.length) return "";
  return matches[matches.length - 1].replace(/,/g, "");
}

function canonicalSlug(url: string): string {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    return decodeURIComponent(parts[parts.length - 1] || "").replace(/\.(html?|aspx?)$/i, "").toLowerCase();
  } catch {
    return "";
  }
}

function slugToTitle(url: string): string {
  const slug = canonicalSlug(url);
  return cleanText(slug.replace(/[-_+]+/g, " ").replace(/\b\d{5,}\b/g, ""));
}

function modelFromUrl(url: string): string {
  const title = slugToTitle(url);
  const match = title.match(/\b([a-z]{1,5}[- ]?[0-9][a-z0-9-]{1,})\b/i);
  return match ? match[1].toUpperCase().replace(/\s+/g, "-") : "";
}

function dedupeWords(value: string): string {
  const words = cleanText(value).split(/\s+/);
  const output: string[] = [];
  for (const word of words) {
    if (output[output.length - 1]?.toLowerCase() !== word.toLowerCase()) output.push(word);
  }
  return output.join(" ");
}

function cleanProductName(value: string, referenceUrl: string): string {
  let name = dedupeWords(value)
    .replace(/\s+/g, " ")
    .replace(/^\s*[-|:]+|[-|:]+\s*$/g, "")
    .trim();
  if (name.length < 8) {
    const slugTitle = slugToTitle(referenceUrl);
    if (slugTitle) name = cleanText(`${name} ${slugTitle}`);
  }
  return name;
}

function bestNameCandidate(candidates: string[], brand: string | undefined, referenceUrl: string): { name: string; reason?: string } {
  const cleaned = candidates.map(cleanText).filter(Boolean);
  const slugTitle = slugToTitle(referenceUrl);
  if (slugTitle) cleaned.push(slugTitle);

  const good = cleaned
    .map((name) => ({ name, reason: getNameAuditReason(name, brand) }))
    .filter((candidate) => !candidate.reason)
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (good) return good;

  const fallback = cleaned.sort((a, b) => b.length - a.length)[0] || "";
  const model = modelFromUrl(referenceUrl);
  const fallbackWithModel = brand && model && getNameAuditReason(fallback, brand) ? `${brand} ${model}` : fallback;
  return {
    name: fallbackWithModel,
    reason: getNameAuditReason(fallbackWithModel, brand) || "weak product name candidate",
  };
}

async function fetchText(url: string, accept = "text/html,application/xhtml+xml"): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "user-agent": USER_AGENT,
      accept,
      "accept-language": "en-US,en;q=0.9,ar;q=0.8",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function fetchHtml(url: string): Promise<string> {
  await sleep(REQUEST_DELAY_MS);
  return fetchText(url);
}

async function fetchJson(url: string): Promise<any | null> {
  try {
    await sleep(REQUEST_DELAY_MS);
    const text = await fetchText(url, "application/json,text/plain,*/*");
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function baseProduct(input: CatalogInput, partial: Partial<ExtractedProduct>): ExtractedProduct {
  const referenceUrl = partial.reference_url || input.url;
  const name = cleanProductName(cleanText(partial.name), referenceUrl);
  return {
    name,
    brand: cleanText(partial.brand),
    model: cleanText(partial.model) || modelFromUrl(referenceUrl),
    price: parsePrice(partial.price),
    description: cleanText(partial.description),
    reference_url: referenceUrl,
    image_source_url: absoluteUrl(partial.image_source_url, input.url),
    category: partial.category || input.category,
    subcategory: partial.subcategory || inferSubcategoryFromText(`${name} ${referenceUrl}`, input.subcategory),
    source: sourceName(input),
    image_policy: input.imagePolicy,
    canonical_slug: canonicalSlug(referenceUrl),
    name_audit_reason: partial.name_audit_reason,
  };
}

function productFromJsonLd(node: any, input: CatalogInput): ExtractedProduct | null {
  const product = Array.isArray(node) ? node.find((item) => item?.["@type"] === "Product") : node;
  if (!product || product["@type"] !== "Product" || !product.name) return null;
  const offer = Array.isArray(product.offers) ? product.offers[0] : product.offers;
  const image = Array.isArray(product.image) ? product.image[0] : product.image;
  return baseProduct(input, {
    name: product.name,
    brand: typeof product.brand === "string" ? product.brand : product.brand?.name,
    model: product.model || product.sku,
    price: String(offer?.price || ""),
    description: product.description,
    reference_url: absoluteUrl(product.url || input.url, input.url) || input.url,
    image_source_url: image,
  });
}

function collectJsonLdProducts(html: string, input: CatalogInput): ExtractedProduct[] {
  const $ = load(html);
  const products: ExtractedProduct[] = [];
  $("script[type='application/ld+json']").each((_, script) => {
    try {
      const parsed = JSON.parse($(script).contents().text());
      const nodes = Array.isArray(parsed) ? parsed : parsed["@graph"] || [parsed];
      for (const node of nodes) {
        const product = productFromJsonLd(node, input);
        if (product) products.push(product);
      }
    } catch {
      // Ignore malformed embedded product data.
    }
  });
  return products;
}

function collectCardProducts($: CheerioAPI, input: CatalogInput, selector: string): ExtractedProduct[] {
  const products: ExtractedProduct[] = [];
  $(selector).each((_, card) => {
    const $card = $(card);
    const link = $card.find("a[href]").first().attr("href") || $card.closest("a[href]").attr("href");
    const referenceUrl = absoluteUrl(link, input.url) || input.url;
    const image =
      $card.find("img[src]").first().attr("src") ||
      $card.find("img[data-src]").first().attr("data-src") ||
      $card.find("img[data-lazy-src]").first().attr("data-lazy-src") ||
      $card.find("img[data-srcset]").first().attr("data-srcset")?.split(/\s+/)[0] ||
      $card.find("img[srcset]").first().attr("srcset")?.split(/\s+/)[0] ||
      $card.find("source[srcset]").first().attr("srcset")?.split(/\s+/)[0];
    const brand = cleanText(
      $card.find("[class*='brand'],[class*='Brand'],[data-testid*='brand']").first().text() ||
        $card.find("img[alt]").first().attr("alt"),
    );
    const titleCandidates = [
      $card.attr("title"),
      $card.find("[title]").first().attr("title"),
      $card.find("a[aria-label]").first().attr("aria-label"),
      $card.find("a[title]").first().attr("title"),
      $card.find("img[alt]").first().attr("alt"),
      $card.find(".woocommerce-loop-product__title,.product-title,.card__heading,.full-unstyled-link").first().text(),
      $card.find("h1,h2,h3,h4,[class*='name'],[class*='Name'],[class*='title'],[class*='Title']").first().text(),
      $card.find("a[href]").first().text(),
    ];
    const bestName = bestNameCandidate(titleCandidates.filter((candidate): candidate is string => Boolean(candidate)), brand, referenceUrl);
    const name = cleanText(bestName.name);
    if (!name || !image || referenceUrl === input.url) return;

    products.push(
      baseProduct(input, {
        name,
        brand,
        model: modelFromUrl(referenceUrl),
        price: $card.find(".price,[class*='price'],[class*='Price'],[data-testid*='price']").first().text() || $card.text(),
        description: "",
        reference_url: referenceUrl,
        image_source_url: image,
        name_audit_reason: bestName.reason,
        subcategory: input.source === "Modyhan" ? inferSubcategoryFromText(`${name} ${referenceUrl}`, input.subcategory) : input.subcategory,
      }),
    );
  });
  return products;
}

function collectEmbeddedJsonProducts(html: string, input: CatalogInput): ExtractedProduct[] {
  const $ = load(html);
  const products: ExtractedProduct[] = [];
  const seen = new Set<any>();

  function visit(node: any) {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    const title = node.name || node.title || node.productName;
    const url = node.url || node.href || node.productUrl || node.slug;
    const image = node.image || node.imageUrl || node.thumbnail || node.media?.url || node.images?.[0]?.url || node.images?.[0]?.src;
    const price = node.price || node.finalPrice || node.salePrice || node.regularPrice || node.priceText;
    if (title && (url || image) && price) {
      const referenceUrl = absoluteUrl(String(url || ""), input.url) || input.url;
      if (referenceUrl !== input.url || image) {
        products.push(
          baseProduct(input, {
            name: String(title),
            brand: node.brand?.name || node.brand || node.vendor,
            model: node.sku || node.model,
            price: String(typeof price === "object" ? price.value || price.amount || "" : price),
            description: node.description,
            reference_url: referenceUrl,
            image_source_url: typeof image === "string" ? image : image?.src || image?.url,
          }),
        );
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else visit(value);
    }
  }

  $("script[type='application/json'],script#__NEXT_DATA__").each((_, script) => {
    try {
      visit(JSON.parse($(script).contents().text()));
    } catch {
      // Ignore unrelated JSON blocks.
    }
  });

  return dedupe(products);
}

function dedupe(products: ExtractedProduct[]): ExtractedProduct[] {
  const seen = new Set<string>();
  return products.filter((product) => {
    const key = product.canonical_slug || `${product.name.toLowerCase()}|${product.reference_url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function nextPageUrl($: CheerioAPI, currentUrl: string): string {
  const relNext = $("a[rel='next']").attr("href");
  const next = relNext || $(".woocommerce-pagination a.next,.next.page-numbers,a.next,.pagination .next").first().attr("href");
  return absoluteUrl(next, currentUrl);
}

async function collectPaginatedHtml(input: CatalogInput, selector: string, maxPages: number): Promise<ExtractedProduct[]> {
  const products: ExtractedProduct[] = [];
  let url = input.url;
  const visited = new Set<string>();
  for (let page = 0; page < maxPages && url && !visited.has(url) && products.length < input.maxProducts; page += 1) {
    visited.add(url);
    let html = "";
    try {
      html = await fetchHtml(url);
    } catch {
      break;
    }
    const $ = load(html);
    const beforeCount = products.length;
    products.push(
      ...collectJsonLdProducts(html, { ...input, url }),
      ...collectEmbeddedJsonProducts(html, { ...input, url }),
      ...collectCardProducts($, { ...input, url }, selector),
    );
    const explicitNext = nextPageUrl($, url);
    if (!explicitNext && products.length === beforeCount) break;
    if (explicitNext) {
      url = explicitNext;
    } else if (url.includes("ehabcenter.com") && page < maxPages - 1) {
      const base = input.url.replace(/\/page\/\d+\/?$/, "/").replace(/\/?$/, "/");
      url = `${base}page/${page + 2}/`;
    } else {
      url = "";
    }
  }
  return dedupe(products).slice(0, input.maxProducts);
}

async function discoverSubcategoryInputs(input: CatalogInput): Promise<CatalogInput[]> {
  if (!input.crawlSubcategories) return [input];
  const html = await fetchHtml(input.url);
  const $ = load(html);
  const discovered = new Map<string, CatalogInput>();
  discovered.set(input.url, input);

  $("a[href]").each((_, link) => {
    const href = absoluteUrl($(link).attr("href"), input.url);
    const text = cleanText($(link).text() || $(link).attr("title") || $(link).attr("aria-label"));
    const subcategory = inferSubcategoryFromText(`${text} ${href}`, input.subcategory);
    const category = inferCategoryForSubcategory(input.category, subcategory);
    if (!href || !isAllowedScope(category, subcategory)) return;
    if (!/small-appliances|personal-care|coffee|parts|accessor|filter|cartridge|replacement|spare|kettle|fryer|mixer|blender|juicer|vacuum|iron|toaster|sandwich|microwave|grinder|processor/i.test(href)) {
      return;
    }
    discovered.set(href, {
      ...input,
      url: href,
      category,
      subcategory,
      crawlSubcategories: false,
      maxProducts: input.maxProducts,
    });
  });

  return Array.from(discovered.values()).slice(0, 25);
}

async function extractShopifyProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  const url = new URL(input.url);
  const match = url.pathname.match(/\/collections\/([^/]+)/);
  const handle = match?.[1];
  const products: ExtractedProduct[] = [];

  if (handle) {
    const maxPages = FULL_CATALOG_MODE ? 20 : 5;
    for (let page = 1; page <= maxPages && products.length < input.maxProducts; page += 1) {
      const jsonUrl = `${url.origin}/collections/${handle}/products.json?limit=250&page=${page}`;
      const json = await fetchJson(jsonUrl);
      const rows = json?.products || [];
      if (!rows.length) break;
      for (const product of rows) {
        const variant = product.variants?.[0];
        const image = product.images?.[0]?.src || product.image?.src;
        products.push(
          baseProduct(input, {
            name: product.title,
            brand: product.vendor,
            model: variant?.sku,
            price: variant?.price,
            description: product.body_html?.replace(/<[^>]*>/g, " "),
            reference_url: `${url.origin}/products/${product.handle}`,
            image_source_url: image,
          }),
        );
      }
    }
  }

  if (products.length) return dedupe(products).slice(0, input.maxProducts);
  return collectPaginatedHtml(input, ".grid__item,.product-card,.card-wrapper,.product-item,li", 10);
}

async function fetchWithPlaywright(url: string): Promise<string | null> {
  try {
    const playwright = await new Function("specifier", "return import(specifier)")("playwright");
    const browser = await playwright.chromium.launch({ headless: true });
    const page = await browser.newPage({ userAgent: USER_AGENT });
    await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
    const html = await page.content();
    await browser.close();
    return html;
  } catch {
    return null;
  }
}

async function extractBtechProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  let products = await collectPaginatedHtml(input, PRODUCT_CARD_SELECTORS.join(","), FULL_CATALOG_MODE ? 15 : 4);
  if (products.length === 0) {
    const html = await fetchWithPlaywright(input.url);
    if (html) {
      const $ = load(html);
      products = dedupe([...collectJsonLdProducts(html, input), ...collectCardProducts($, input, PRODUCT_CARD_SELECTORS.join(","))]).slice(
        0,
        input.maxProducts,
      );
    }
  }
  return products;
}

async function extractStrongCoffeeProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  const homepage = await fetchHtml(input.url);
  const $ = load(homepage);
  const links = new Set<string>([input.url]);
  $("a[href]").each((_, link) => {
    const href = absoluteUrl($(link).attr("href"), input.url);
    if (/\/(shop|collections|collection|product-category|products?|product)\b/i.test(href)) links.add(href);
  });

  const products: ExtractedProduct[] = [];
  for (const link of Array.from(links).slice(0, 6)) {
    try {
      const scopedInput = { ...input, url: link };
      if (link.includes("/collections/")) {
        products.push(...(await extractShopifyProducts(scopedInput)));
      } else {
        products.push(...(await collectPaginatedHtml(scopedInput, ".product,li.product,.product-card,.grid__item,.card-wrapper,article", 3)));
      }
    } catch {
      // Keep discovery best-effort.
    }
    if (products.length >= input.maxProducts) break;
  }
  return dedupe(products).slice(0, input.maxProducts);
}

async function extractWooCommerceProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  const scopedInputs = await discoverSubcategoryInputs(input);
  const products: ExtractedProduct[] = [];
  for (const scoped of scopedInputs) {
    try {
      products.push(
        ...(await collectPaginatedHtml(
          scoped,
          ".products .product,li.product,.product,.product-small,.type-product,.woocommerce ul.products li",
          FULL_CATALOG_MODE ? 12 : 8,
        )),
      );
    } catch {
      // Category failures are handled by the top-level input audit.
    }
    if (products.length >= input.maxProducts) break;
  }

  if (products.length === 0) {
    try {
      await fs.mkdir(FAILED_PAGES_DIR, { recursive: true });
      const html = await fetchHtml(input.url);
      const safeName = `${sourceName(input)}-${input.subcategory}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      await fs.writeFile(path.join(FAILED_PAGES_DIR, `ehab_${safeName}.html`), html);
    } catch {
      // Snapshot capture should not fail the full run.
    }
  }

  return dedupe(products).slice(0, input.maxProducts);
}

async function extractRayaProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  const scopedInputs = await discoverSubcategoryInputs(input);
  const products: ExtractedProduct[] = [];
  for (const scoped of scopedInputs) {
    try {
      products.push(
        ...(await collectPaginatedHtml(
          scoped,
          "[data-testid*='product'],[class*='product'],[class*='Product'],.product-item,.product-card,article,li",
          FULL_CATALOG_MODE ? 15 : 8,
        )),
      );
    } catch {
      // Keep crawling other discovered category URLs.
    }
    if (products.length >= input.maxProducts) break;
  }
  return dedupe(products)
    .filter((product) => isAllowedScope(product.category, product.subcategory))
    .slice(0, input.maxProducts);
}

export async function extractProducts(input: CatalogInput): Promise<ExtractedProduct[]> {
  const hostname = new URL(input.url).hostname;
  let products: ExtractedProduct[];
  if (hostname.includes("cafelax.com")) {
    products = await extractShopifyProducts(input);
  } else if (hostname.includes("ehabcenter.com")) {
    products = await extractWooCommerceProducts(input);
  } else if (hostname.includes("modyhan.com")) {
    products = await extractWooCommerceProducts(input);
  } else if (hostname.includes("rayashop.com")) {
    products = await extractRayaProducts(input);
  } else if (hostname.includes("strongcoffee-eg.com")) {
    products = await extractStrongCoffeeProducts(input);
  } else {
    products = await extractBtechProducts(input);
  }

  const safeName = `${sourceName(input)}-${input.subcategory}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  await fs.writeFile(
    path.join(RAW_DIR, `${safeName}.json`),
    JSON.stringify({ input, found: products.length, products }, null, 2),
  );

  return products.slice(0, input.maxProducts);
}
