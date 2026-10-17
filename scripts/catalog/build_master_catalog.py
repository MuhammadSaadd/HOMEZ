import csv
import json
import re
from pathlib import Path
from datetime import date

ROOT = Path(r"d:\Website")
FINAL_DIR = ROOT / "data" / "import" / "final"
REVIEW_DIR = FINAL_DIR / "review"
SCRIPTS_DIR = ROOT / "scripts"


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def category_guess(name: str) -> str:
    n = name.lower()
    if any(k in n for k in ["trimmer", "shaver", "hair", "epilator", "toothbrush", "ipl"]):
        return "Personal Care"
    if any(k in n for k in ["thermometer", "oximeter", "nebulizer", "blood pressure", "tens", "ems"]):
        return "Health Care"
    if any(k in n for k in ["air fryer", "kettle", "blender", "mixer", "toaster", "food processor", "microwave"]):
        return "Small Appliances"
    if any(k in n for k in ["espresso", "coffee machine", "moka", "bean-to-cup", "capsule machine", "grinder"]):
        return "Coffee Machines"
    if any(k in n for k in ["capsule", "pod", "beans", "ground coffee", "instant", "syrup", "tamper", "pitcher", "knock box"]):
        return "Coffee"
    if any(k in n for k in ["filter", "carafe", "burr", "portafilter", "spare"]):
        return "Spare Parts"
    return "Small Appliances"


def model_guess(name: str) -> str:
    m = re.search(r"\b([A-Z]{1,6}[0-9][A-Z0-9./+\-]{1,20})\b", name)
    if m:
        return m.group(1)
    return ""


def brand_guess(name: str) -> str:
    known = [
        "DeLonghi", "Philips", "Kenwood", "Breville", "Bialetti", "Nescafe", "Nespresso", "Lavazza",
        "Braun", "Panasonic", "Tefal", "Black & Decker", "Tornado", "Omron", "Beurer", "Oral-B",
        "Jacobs", "Moulinex", "Wahl", "Remington", "BaByliss", "Baratza", "Hario", "Timemore"
    ]
    for b in known:
        if b.lower().replace("&", "") in name.lower().replace("&", ""):
            return b
    return "Unknown"


def parse_bullet_sources(path: Path):
    txt = path.read_text(encoding="utf-8", errors="ignore")
    chunks = txt.split("•")
    items = []
    for raw in chunks[1:]:
        part = raw.replace("\n", " ").strip()
        if len(part) < 8:
            continue
        # trim at price marker / separator
        title = re.split(r"~EGP| \| |  n | nn | SECTION", part)[0].strip(" -–:;")
        if not title or len(title) < 5:
            continue
        price_match = re.search(r"~EGP\s*([0-9,]+)", part)
        price = int(price_match.group(1).replace(",", "")) if price_match else None
        items.append(
            {
                "name": title,
                "brand": brand_guess(title),
                "model": model_guess(title),
                "category": category_guess(title),
                "source_reference": str(path.relative_to(ROOT)),
                "price_egp": price,
                "source_confidence": "low",
                "source_notes": "Parsed from bullet item; needs client verification",
            }
        )
    return items


def load_pipeline_rows():
    rows = []
    for f in list(FINAL_DIR.glob("*_final_ready.csv")) + list(REVIEW_DIR.glob("*_review.csv")):
        with f.open("r", encoding="utf-8", newline="") as fh:
            for r in csv.DictReader(fh):
                rows.append(r)
    out = []
    for r in rows:
        brand = r.get("brand", "").strip()
        model = r.get("model", "").strip()
        name = r.get("name", "").strip()
        category = r.get("category", "").strip()
        image_url = r.get("image_source_url", "").strip()
        price = r.get("price", "").strip()
        out.append(
            {
                "name": name,
                "brand": brand,
                "model": model,
                "category": category,
                "source_reference": "pipeline_rebuild_csv",
                "source_url_or_reference": r.get("reference_url", "").strip() or "pipeline_rebuild_csv",
                "review_status": "pending_client_review",
                "client_approved": False,
                "hidden": False,
                "price_egp": int(price) if price.isdigit() else None,
                "market_lowest_price_egp": int(price) if price.isdigit() else None,
                "market_reference_source": r.get("reference_source", "").strip() or "",
                "market_reference_url": r.get("reference_url", "").strip() or "",
                "description": r.get("description", "").strip(),
                "specs": r.get("specifications", "").strip(),
                "image_url": image_url or "",
                "product_page_url": r.get("product_page_url", "").strip() or "",
                "needs_price": (price == ""),
                "needs_image": (image_url == ""),
                "needs_client_approval": True,
                "source_confidence": "medium",
                "source_notes": r.get("source_notes", "").strip() or "",
                "manual_upload_required": (image_url == ""),
                "expected_local_filename": f"{slugify(brand)}-{slugify(model or name[:24])}.webp",
                "image_status": "ready" if image_url else "missing",
                "possible_duplicate": False,
                "duplicate_notes": "",
            }
        )
    return out


def merge_catalog(base, extras):
    seen = set()
    merged = []
    # strict dedupe by brand+model+category
    for p in base:
        key = (p["brand"].lower(), p["model"].lower(), p["category"].lower())
        seen.add(key)
        merged.append(p)
    for e in extras:
        key = (e["brand"].lower(), e["model"].lower(), e["category"].lower())
        if e["model"] and key in seen:
            continue
        seen.add(key)
        merged.append(
            {
                "name": e["name"],
                "brand": e["brand"],
                "model": e["model"],
                "category": e["category"],
                "source_reference": e["source_reference"],
                "source_url_or_reference": e["source_reference"],
                "review_status": "pending_client_review",
                "client_approved": False,
                "hidden": False,
                "price_egp": e["price_egp"],
                "market_lowest_price_egp": e["price_egp"],
                "market_reference_source": "Specialist PDF extract",
                "market_reference_url": e["source_reference"],
                "description": "",
                "specs": "",
                "image_url": "",
                "product_page_url": "",
                "needs_price": e["price_egp"] is None,
                "needs_image": True,
                "needs_client_approval": True,
                "source_confidence": e["source_confidence"],
                "source_notes": e["source_notes"],
                "manual_upload_required": True,
                "expected_local_filename": f"{slugify(e['brand'])}-{slugify(e['model'] or e['name'][:24])}.webp",
                "image_status": "missing",
                "possible_duplicate": False,
                "duplicate_notes": "",
            }
        )
    return merged


def mark_possible_duplicates(items):
    by_name = {}
    for i, p in enumerate(items):
        n = p["name"].lower().strip()
        by_name.setdefault(n, []).append(i)
    for _, idxs in by_name.items():
        if len(idxs) > 1:
            for i in idxs:
                items[i]["possible_duplicate"] = True
                items[i]["duplicate_notes"] = "Same product name appears multiple times; verify manually."


def write_csv(path: Path, rows):
    cols = [
        "name", "brand", "model", "category",
        "source_url_or_reference", "review_status", "client_approved", "hidden",
        "price_egp", "market_lowest_price_egp", "market_reference_source", "market_reference_url",
        "description", "specs", "image_url", "product_page_url",
        "needs_price", "needs_image", "needs_client_approval",
        "source_confidence", "source_notes",
        "manual_upload_required", "expected_local_filename", "image_status",
        "possible_duplicate", "duplicate_notes",
    ]
    with path.open("w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in cols})


def main():
    base = load_pipeline_rows()
    extras = parse_bullet_sources(SCRIPTS_DIR / "specialist_catalog.txt") + parse_bullet_sources(SCRIPTS_DIR / "small_appliances_catalog.txt")
    merged = merge_catalog(base, extras)
    mark_possible_duplicates(merged)

    json_path = ROOT / "master_product_catalog_review.json"
    csv_path = ROOT / "master_product_catalog_review.csv"
    json_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    write_csv(csv_path, merged)

    needs_images = [p for p in merged if p.get("needs_image")]
    needs_prices = [p for p in merged if p.get("needs_price")]
    duplicates = [p for p in merged if p.get("possible_duplicate")]
    priced = [p for p in merged if p.get("market_lowest_price_egp") is not None]

    # Required reports
    (ROOT / "client_approval_queue.md").write_text(
        "\n".join([
            "# Client Approval Queue",
            "",
            f"Generated: {date.today()}",
            f"Total pending client review: {len(merged)}",
            "",
            "| Category | Brand | Model | Name | needs_price | needs_image |",
            "|---|---|---|---|---|---|",
            *[
                f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {'yes' if p['needs_price'] else 'no'} | {'yes' if p['needs_image'] else 'no'} |"
                for p in merged
            ],
        ]),
        encoding="utf-8",
    )

    (ROOT / "products_needing_images.md").write_text(
        "\n".join([
            "# Products Needing Images",
            "",
            f"Total: {len(needs_images)}",
            "",
            "| Category | Brand | Model | Name | expected_local_filename |",
            "|---|---|---|---|---|",
            *[f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {p['expected_local_filename']} |" for p in needs_images],
        ]),
        encoding="utf-8",
    )

    (ROOT / "products_needing_prices.md").write_text(
        "\n".join([
            "# Products Needing Prices",
            "",
            f"Total: {len(needs_prices)}",
            "",
            "| Category | Brand | Model | Name |",
            "|---|---|---|---|",
            *[f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} |" for p in needs_prices],
        ]),
        encoding="utf-8",
    )

    (ROOT / "possible_duplicates.md").write_text(
        "\n".join([
            "# Possible Duplicates",
            "",
            f"Total flagged: {len(duplicates)}",
            "",
            "| Category | Brand | Model | Name | Duplicate Notes |",
            "|---|---|---|---|---|",
            *[f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {p['duplicate_notes']} |" for p in duplicates],
        ]),
        encoding="utf-8",
    )

    (ROOT / "market_price_reference_report.md").write_text(
        "\n".join([
            "# Market Price Reference Report",
            "",
            f"Products with lowest-price coverage: {len(priced)}",
            f"Products missing market price: {len(merged) - len(priced)}",
            "",
            "| Category | Brand | Model | Name | market_lowest_price_egp | market_reference_source | market_reference_url |",
            "|---|---|---|---|---:|---|---|",
            *[
                f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {p['market_lowest_price_egp']} | {p['market_reference_source']} | {p['market_reference_url']} |"
                for p in priced
            ],
        ]),
        encoding="utf-8",
    )

    by_cat = {}
    for p in merged:
        by_cat[p["category"]] = by_cat.get(p["category"], 0) + 1
    (ROOT / "ingestion_coverage_report.md").write_text(
        "\n".join([
            "# Ingestion Coverage Report",
            "",
            f"Total master catalog products: {len(merged)}",
            "",
            "| Category | Count |",
            "|---|---:|",
            *[f"| {k} | {v} |" for k, v in sorted(by_cat.items())],
            "",
            "## Sources Used",
            "- Pipeline rebuild CSV outputs",
            "- scripts/specialist_catalog.txt",
            "- scripts/small_appliances_catalog.txt",
            "- Existing category product files under scripts/catalog/data",
            "",
            "## Online Source Targets for next enrichment phase",
            "- Amazon.eg",
            "- Noon Egypt",
            "- B.TECH",
            "- 2B Egypt",
            "- Raya",
            "- Elaraby",
            "- Cairo Sales",
            "- Jumia Egypt",
            "- Official brand pages",
        ]),
        encoding="utf-8",
    )

    # local/export workflow files (if no persistent admin backend)
    wf = ROOT / "scripts" / "catalog" / "data" / "workflow-state"
    wf.mkdir(parents=True, exist_ok=True)
    for fn in ["approved_products.json", "hidden_products.json", "deleted_products.json", "correction_queue.json"]:
        (wf / fn).write_text("[]\n", encoding="utf-8")

    print(json.dumps({
        "total": len(merged),
        "needs_images": len(needs_images),
        "needs_prices": len(needs_prices),
        "duplicates": len(duplicates),
        "pending_review": len(merged),
        "lowest_price_coverage": len(priced),
    }))


if __name__ == "__main__":
    main()
