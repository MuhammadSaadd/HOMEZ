import json
from pathlib import Path

ROOT = Path(r"d:\Website")
MASTER = ROOT / "master_product_catalog_review.json"


def main():
    rows = json.loads(MASTER.read_text(encoding="utf-8"))
    visible = [p for p in rows if not p.get("hidden", False)]
    needing_images = [p for p in visible if not (p.get("image_url") or "").strip()]
    ready = [
        p for p in visible
        if p.get("client_approved") is True
        and p.get("market_lowest_price_egp") is not None
        and (p.get("image_url") or "").strip()
    ]

    (ROOT / "products_needing_images.md").write_text(
        "\n".join([
            "# Products Needing Images",
            "",
            f"Total visible products needing images: {len(needing_images)}",
            "",
            "| Category | Brand | Model | Name | expected_local_filename |",
            "|---|---|---|---|---|",
            *[
                f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} | {p.get('expected_local_filename','')} |"
                for p in needing_images
            ],
        ]),
        encoding="utf-8",
    )

    (ROOT / "products_ready.md").write_text(
        "\n".join([
            "# Products Ready",
            "",
            f"Total ready products: {len(ready)}",
            "",
            "| Category | Brand | Model | Name | market_lowest_price_egp | image_url |",
            "|---|---|---|---|---:|---|",
            *[
                f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} | {p.get('market_lowest_price_egp','')} | {p.get('image_url','')} |"
                for p in ready
            ],
        ]),
        encoding="utf-8",
    )

    (ROOT / "client_approval_queue.md").write_text(
        "\n".join([
            "# Client Approval Queue",
            "",
            f"Total visible products: {len(visible)}",
            "",
            "| Category | Brand | Model | Name | approval | price_status | image_status |",
            "|---|---|---|---|---|---|---|",
            *[
                f"| {p.get('category','')} | {p.get('brand','')} | {p.get('model','')} | {p.get('name','')} | {'approved' if p.get('client_approved') else 'pending'} | {'ready' if p.get('market_lowest_price_egp') is not None else 'missing'} | {'ready' if (p.get('image_url') or '').strip() else 'missing'} |"
                for p in visible
            ],
        ]),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
