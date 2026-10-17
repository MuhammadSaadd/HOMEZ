import csv
import re
from pathlib import Path

ROOT = Path(r"d:\Website")
DATA_DIR = ROOT / "scripts" / "catalog" / "data"
FINAL_DIR = ROOT / "data" / "import" / "final"
REVIEW_DIR = FINAL_DIR / "review"

READY_FILES = list(FINAL_DIR.glob("*_final_ready.csv"))
REVIEW_FILES = list(REVIEW_DIR.glob("*_review.csv"))

all_products = []
for f in READY_FILES + REVIEW_FILES:
    if not f.exists():
        continue
    with f.open("r", encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            all_products.append(row)

by_category = {}
for p in all_products:
    cat = p.get("category", "")
    by_category.setdefault(cat, []).append(p)

def is_missing_image(p):
    return (p.get("image_source_url", "") or "").strip() == ""

def is_missing_price(p):
    return (p.get("price", "") or "").strip() == ""

needs_images = [p for p in all_products if is_missing_image(p)]
needs_prices = [p for p in all_products if is_missing_price(p)]
approval_queue = list(all_products)

inventory_lines = [
    "# Full Catalog Inventory Report",
    "",
    f"Total products: {len(all_products)}",
    "",
    "| Category | Products | Missing Images | Missing Prices |",
    "|---|---:|---:|---:|",
]
for cat, items in by_category.items():
    mi = sum(1 for p in items if is_missing_image(p))
    mp = sum(1 for p in items if is_missing_price(p))
    inventory_lines.append(f"| {cat} | {len(items)} | {mi} | {mp} |")

(DATA_DIR / "full_catalog_inventory_report.md").write_text("\n".join(inventory_lines), encoding="utf-8")

img_lines = [
    "# Products Needing Images",
    "",
    f"Total products needing images: {len(needs_images)}",
    "",
    "| Category | Brand | Model | Product Name | product_page_url | expected_local_filename |",
    "|---|---|---|---|---|---|",
]
for p in needs_images:
    brand_slug = re.sub(r"[^a-z0-9]+", "-", p["brand"].lower()).strip("-")
    model_slug = re.sub(r"[^a-z0-9]+", "-", p["model"].lower()).strip("-")
    expected = f"{brand_slug}-{model_slug}.webp"
    page = p.get("product_page_url", "") or "N/A"
    img_lines.append(
        f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} | {page} | {expected} |"
    )

(DATA_DIR / "products_needing_images.md").write_text("\n".join(img_lines), encoding="utf-8")

price_lines = [
    "# Products Needing Prices",
    "",
    f"Total products needing prices: {len(needs_prices)}",
    "",
    "| Category | Brand | Model | Product Name |",
    "|---|---|---|---|",
]
for p in needs_prices:
    price_lines.append(f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} |")

(DATA_DIR / "products_needing_prices.md").write_text("\n".join(price_lines), encoding="utf-8")

approval_lines = [
    "# Client Approval Queue",
    "",
    "Queue policy: all products require explicit client/admin approval before READY.",
    "",
    f"Total products in approval queue: {len(approval_queue)}",
    "",
    "| Category | Brand | Model | Product Name | needs_price | needs_image |",
    "|---|---|---|---|---|---|",
]
for p in approval_queue:
    needs_price = "yes" if is_missing_price(p) else "no"
    needs_image = "yes" if is_missing_image(p) else "no"
    approval_lines.append(
        f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} | {needs_price} | {needs_image} |"
    )

(DATA_DIR / "client_approval_queue.md").write_text("\n".join(approval_lines), encoding="utf-8")

print(f"total={len(all_products)} needs_images={len(needs_images)} needs_prices={len(needs_prices)} queue={len(approval_queue)}")
