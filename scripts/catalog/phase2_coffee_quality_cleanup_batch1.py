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
    pending = [p for p in rows if p.get("hidden") is not True]
    duplicates = [p for p in rows if p.get("possible_duplicate")]
    by_cat = {}
    for p in pending:
        by_cat[p["category"]] = by_cat.get(p["category"], 0) + 1

    (ROOT / "client_approval_queue.md").write_text(
        "\n".join([
            "# Client Approval Queue",
            "",
            f"Total visible pending client review: {len(pending)}",
            "",
            "| Category | Brand | Model | Name | needs_price | needs_image |",
            "|---|---|---|---|---|---|",
            *[
                f"| {p['category']} | {p['brand']} | {p['model']} | {p['name']} | {'yes' if p.get('needs_price') else 'no'} | {'yes' if p.get('needs_image') else 'no'} |"
                for p in pending
            ],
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

    (ROOT / "ingestion_coverage_report.md").write_text(
        "\n".join([
            "# Ingestion Coverage Report",
            "",
            f"Total master catalog products (all): {len(rows)}",
            f"Visible products (hidden=false): {len(pending)}",
            "",
            "| Category | Visible Count |",
            "|---|---:|",
            *[f"| {k} | {v} |" for k, v in sorted(by_cat.items())],
            "",
            "## Notes",
            "- Hidden rows are retained for audit and correction workflows.",
            "- Coffee Machines quality cleanup batch 1 applied to low-confidence rows only.",
        ]),
        encoding="utf-8",
    )


def class_from_name(name: str):
    n = name.lower()
    if "contact modyhan" in n or "=== page" in n or "elaraby service" in n or "data compiled" in n:
        return "MALFORMED_LINE"
    wrong_cat_tokens = [
        "beans", "caps", "pods", "capsule reusable", "descaling kit", "coffee scale",
        "portafilter", "gasket", "solenoid valve",
    ]
    if any(t in n for t in wrong_cat_tokens):
        return "WRONG_CATEGORY"
    return ""


def main():
    rows = json.loads(MASTER_JSON.read_text(encoding="utf-8"))
    coffee = [p for p in rows if p.get("category") == "Coffee Machines"]

    # map models to detect duplicates inside Coffee Machines
    by_model = {}
    for p in coffee:
        m = (p.get("model") or "").strip().upper()
        if m:
            by_model.setdefault(m, []).append(p)

    reviewed = 0
    valid_count = 0
    hidden_count = 0
    dup_count = 0
    manual_count = 0

    for p in coffee:
        if p.get("source_confidence") != "low":
            continue
        reviewed += 1
        name = p.get("name", "")
        model = (p.get("model") or "").strip().upper()

        cls = class_from_name(name)

        if cls in {"MALFORMED_LINE", "WRONG_CATEGORY"}:
            p["hidden"] = True
            p["review_status"] = "needs_correction"
            p["source_notes"] = f"[QUALITY_CLASS={cls}] Hidden by coffee quality cleanup: non-product or category mismatch in Coffee Machines."
            p["needs_client_approval"] = False
            p["source_confidence"] = "low"
            hidden_count += 1
            continue

        has_duplicate = model and len(by_model.get(model, [])) > 1
        if has_duplicate:
            p["possible_duplicate"] = True
            p["duplicate_notes"] = f"Matched Coffee Machines model '{model}' appears in multiple rows; keep all pending manual merge."
            p["source_notes"] = f"[QUALITY_CLASS=DUPLICATE] Duplicate-candidate row kept for manual review."
            p["review_status"] = "pending_client_review"
            p["source_confidence"] = "low"
            dup_count += 1
            continue

        # valid product candidates: coherent machine/grinder tokens
        n = name.lower()
        if any(t in n for t in ["espresso", "coffee machine", "grinder", "moka", "barista", "magnifica", "specialista", "citiz", "kmix"]):
            p["source_confidence"] = "medium"
            p["source_notes"] = "[QUALITY_CLASS=VALID_PRODUCT] Coherent Coffee Machines item retained; brand/model still needs market verification."
            p["review_status"] = "pending_client_review"
            valid_count += 1
        else:
            p["source_confidence"] = "low"
            p["source_notes"] = "[QUALITY_CLASS=NEEDS_MANUAL_REVIEW] Ambiguous naming/model mapping; requires manual verification."
            p["review_status"] = "pending_client_review"
            manual_count += 1

    # keep workflow gates
    for p in rows:
        if p.get("hidden") is True:
            continue
        p["client_approved"] = False
        p["needs_client_approval"] = True
        p["review_status"] = p.get("review_status") or "pending_client_review"

    MASTER_JSON.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    write_csv(MASTER_CSV, rows)
    regenerate_reports(rows)

    coffee_visible = sum(1 for p in coffee if p.get("hidden") is not True)
    print(json.dumps({
        "low_confidence_reviewed_count": reviewed,
        "valid_products": valid_count,
        "hidden_malformed_wrong_category": hidden_count,
        "duplicate_candidates": dup_count,
        "manual_review_remaining": manual_count,
        "coffee_machines_final_count_visible": coffee_visible,
    }))


if __name__ == "__main__":
    main()
