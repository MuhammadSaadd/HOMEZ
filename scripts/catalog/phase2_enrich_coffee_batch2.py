import csv
import json
from pathlib import Path

ROOT = Path(r"d:\Website")
MASTER_JSON = ROOT / "master_product_catalog_review.json"
MASTER_CSV = ROOT / "master_product_catalog_review.csv"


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
    visible = [p for p in rows if p.get("hidden") is not True]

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
            f"Total visible pending client review: {len(visible)}",
            "",
            "| Category | Brand | Model | Name | needs_price | needs_image |",
            "|---|---|---|---|---|---|",
            *[
                f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {'yes' if p.get('needs_price') else 'no'} | {'yes' if p.get('needs_image') else 'no'} |"
                for p in visible
            ],
        ]),
        encoding="utf-8",
    )


def main():
    rows = json.loads(MASTER_JSON.read_text(encoding="utf-8"))
    coffee_visible = [p for p in rows if p.get("category") == "Coffee Machines" and p.get("hidden") is not True]

    prices_added = 0
    pages_added = 0
    images_added = 0

    # Exact-model page mapping from previously verified sources.
    page_map = {
        "EC885M": ("Official", "https://www.delonghi.com/en-us/s/EC885M"),
        "EC9335R": ("Official", "https://www.delonghi.com/en-us/s/EC9335R"),
        "ECAM220": ("Official", "https://www.delonghi.com/en/s/ECAM220.30.SB"),
        "ECAM290": ("Official", "https://www.delonghi.com/en/s/ECAM290.31.SB"),
        "KG521M": ("Official", "https://www.delonghi.com/en/p/coffee-grinders-kg521.m-dedica-electric-coffee-grinder/KG521.M.html"),
        "KG210": ("Official", "https://www.delonghi.com/en/s/KG210"),
        "GENIO S": ("Amazon.eg", "https://www.amazon.eg/-/en/Nescafe-Dolce-Gusto-Coffee-Machine/dp/B09CFH57N2"),
        "PICCOLO XS": ("Amazon.eg", "https://www.amazon.eg/-/en/DeLonghi-Nescaf%C3%A9-Espresso-Cappuccino-EDG210-B/dp/B09QP35ZKF"),
    }

    for p in coffee_visible:
        model = (p.get("model") or "").strip().upper()
        name_u = (p.get("name") or "").upper()
        before_page = (p.get("product_page_url") or "").strip()
        before_price = p.get("market_lowest_price_egp")
        before_image = (p.get("image_url") or "").strip()

        for k, (src, url) in page_map.items():
            if k in model or k in name_u:
                if not before_page:
                    p["product_page_url"] = url
                    pages_added += 1
                # keep notes traceable
                if p.get("source_notes"):
                    if "page_enriched_batch2" not in p["source_notes"]:
                        p["source_notes"] += f" | page_enriched_batch2:{src}"
                else:
                    p["source_notes"] = f"page_enriched_batch2:{src}"
                break

        # ES020 has no exact credible Egyptian listing found in batch2 source sweep; keep as missing price.
        if ("ES020" in model or "ES020" in name_u) and p.get("needs_price"):
            p["source_confidence"] = "low"
            p["source_notes"] = "Exact ES020 Egypt listing not confidently found on priority sources in batch 2; price remains pending."

        if before_price in [None, ""] and p.get("market_lowest_price_egp") not in [None, ""]:
            prices_added += 1
        if before_image == "" and (p.get("image_url") or "").strip():
            images_added += 1

    # Recompute global workflow fields without changing hidden rows
    for p in rows:
        if p.get("hidden") is True:
            continue
        has_price = p.get("market_lowest_price_egp") is not None
        has_image = (p.get("image_url") or "").strip() != ""
        p["needs_price"] = not has_price
        p["needs_image"] = not has_image
        p["needs_client_approval"] = True
        p["client_approved"] = False
        p["manual_upload_required"] = not has_image
        p["image_status"] = "ready" if has_image else "missing"

    MASTER_JSON.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    write_csv(MASTER_CSV, rows)
    regenerate_reports(rows)

    coffee_after = [p for p in rows if p.get("category") == "Coffee Machines" and p.get("hidden") is not True]
    print(json.dumps({
        "visible_coffee_machines_processed": len(coffee_after),
        "prices_added": prices_added,
        "product_pages_added": pages_added,
        "images_added": images_added,
        "still_missing_prices": sum(1 for p in coffee_after if p.get("needs_price")),
        "still_missing_images": sum(1 for p in coffee_after if p.get("needs_image")),
        "duplicate_candidates_preserved": sum(1 for p in coffee_after if p.get("possible_duplicate")),
    }))


if __name__ == "__main__":
    main()
