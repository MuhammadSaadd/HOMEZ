import csv
import json
from pathlib import Path

ROOT = Path(r"d:\Website")
MASTER_JSON = ROOT / "master_product_catalog_review.json"
MASTER_CSV = ROOT / "master_product_catalog_review.csv"


def load():
    return json.loads(MASTER_JSON.read_text(encoding="utf-8"))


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


def regenerate_reports(rows):
    needs_images = [p for p in rows if p.get("needs_image")]
    needs_prices = [p for p in rows if p.get("needs_price")]
    priced = [p for p in rows if p.get("market_lowest_price_egp") is not None]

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

    (ROOT / "market_price_reference_report.md").write_text(
        "\n".join([
            "# Market Price Reference Report",
            "",
            f"Products with lowest-price coverage: {len(priced)}",
            f"Products missing market price: {len(rows) - len(priced)}",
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

    (ROOT / "client_approval_queue.md").write_text(
        "\n".join([
            "# Client Approval Queue",
            "",
            f"Total pending client review: {len(rows)}",
            "",
            "| Category | Brand | Model | Name | needs_price | needs_image |",
            "|---|---|---|---|---|---|",
            *[
                f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {'yes' if p['needs_price'] else 'no'} | {'yes' if p['needs_image'] else 'no'} |"
                for p in rows
            ],
        ]),
        encoding="utf-8",
    )


def main():
    rows = load()
    coffee = [p for p in rows if p.get("category") == "Coffee Machines"]

    prices_added = 0
    pages_added = 0
    images_added = 0
    low_conf = 0

    # Exact-match enrichment from Egyptian retailer pages (batch 1)
    by_model = {
        "GENIO S": {
            "market_lowest_price_egp": 7219,
            "market_reference_source": "Amazon.eg",
            "market_reference_url": "https://www.amazon.eg/-/en/Nescafe-Dolce-Gusto-Coffee-Machine/dp/B09CFH57N2",
            "product_page_url": "https://www.amazon.eg/-/en/Nescafe-Dolce-Gusto-Coffee-Machine/dp/B09CFH57N2",
            "source_confidence": "medium",
            "source_notes": "Matched as Genio S Plus family listing on Amazon.eg; verify exact sub-variant before approval.",
        },
        "PICCOLO XS": {
            "market_lowest_price_egp": 4500,
            "market_reference_source": "Coffee Hub Egypt",
            "market_reference_url": "https://coffeehubeg.com/products/delonghi-dolce-gusto-piccolo-xs-machine-black",
            "product_page_url": "https://www.amazon.eg/-/en/DeLonghi-Nescaf%C3%A9-Espresso-Cappuccino-EDG210-B/dp/B09QP35ZKF",
            "source_confidence": "medium",
            "source_notes": "Price captured from Egypt specialty retailer listing; verify current stock/price at approval time.",
        },
    }

    for p in coffee:
        model = (p.get("model") or "").strip().upper()
        name_u = (p.get("name") or "").upper()

        # Add low-confidence flags for malformed/ambiguous records in coffee-machines bucket
        if (p.get("brand") == "Unknown" and not model) or ("CONTACT MODYHAN" in name_u) or ("ELARABY SERVICE" in name_u):
            if p.get("source_confidence") != "low":
                low_conf += 1
            p["source_confidence"] = "low"
            p["source_notes"] = "Parsed line appears non-product or malformed; keep for manual cleanup and client review."
            p["needs_price"] = True
            p["needs_image"] = True
            p["manual_upload_required"] = True
            p["image_status"] = "missing"
            continue

        for key, enrich in by_model.items():
            if key in model or key in name_u:
                before_price = p.get("market_lowest_price_egp")
                before_page = (p.get("product_page_url") or "").strip()
                before_image = (p.get("image_url") or "").strip()

                p["market_lowest_price_egp"] = enrich["market_lowest_price_egp"]
                p["market_reference_source"] = enrich["market_reference_source"]
                p["market_reference_url"] = enrich["market_reference_url"]
                p["product_page_url"] = enrich["product_page_url"]
                p["source_confidence"] = enrich["source_confidence"]
                p["source_notes"] = enrich["source_notes"]
                p["needs_price"] = False

                if before_price in [None, ""]:
                    prices_added += 1
                if before_page == "" and p["product_page_url"]:
                    pages_added += 1
                if before_image == "" and (p.get("image_url") or "").strip():
                    images_added += 1
                break

        # Ambiguous brand/model mapping rows
        if (p.get("model") or "").strip() in ["EP2231/40", "HD2573", "ES020"] and p.get("source_confidence") != "low":
            p["source_confidence"] = "low"
            p["source_notes"] = "Brand/model mapping conflict detected in source text; requires manual validation before pricing/image enrichment."
            low_conf += 1

    # Recompute generic workflow fields globally
    for p in rows:
        has_price = p.get("market_lowest_price_egp") is not None
        has_image = (p.get("image_url") or "").strip() != ""
        p["needs_price"] = not has_price
        p["needs_image"] = not has_image
        p["needs_client_approval"] = True
        p["review_status"] = "pending_client_review"
        p["client_approved"] = False
        p["hidden"] = False
        p["manual_upload_required"] = not has_image
        p["image_status"] = "ready" if has_image else "missing"

    MASTER_JSON.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    write_csv(MASTER_CSV, rows)
    regenerate_reports(rows)

    cm_after = [p for p in rows if p.get("category") == "Coffee Machines"]
    print(json.dumps({
        "coffee_machines_processed": len(cm_after),
        "prices_added": prices_added,
        "product_pages_added": pages_added,
        "images_added": images_added,
        "coffee_missing_prices": sum(1 for p in cm_after if p.get("needs_price")),
        "coffee_missing_images": sum(1 for p in cm_after if p.get("needs_image")),
        "low_confidence_items": sum(1 for p in cm_after if p.get("source_confidence") == "low"),
    }))


if __name__ == "__main__":
    main()
