# FINAL IMPORT INSTRUCTIONS

## Exact CSVs to import (ready now)
- `data/import/final/coffee_final_ready.csv`
- `data/import/final/coffee_machines_final_ready.csv`
- `data/import/final/small_appliances_final_ready.csv`

## Exact files NOT to import now
- Any file under `data/import/batches/` (intermediate/master/legacy batches)
- Any file under `data/import/final/review/`
- Any file under `data/import/final/rejected/`
- Other final-ready categories (`spare_parts`, `personal_care`, `health_care`) until phase-2 activation plan

## Recommended import order
1. `coffee_final_ready.csv`
2. `coffee_machines_final_ready.csv`
3. `small_appliances_final_ready.csv`

## Recommended activation order
1. Keep all imported rows `is_active=false` initially.
2. Activate only rows with:
   - `activation_status=ready`
   - clean images / no unresolved image review flags
   - valid category mapping and pricing checks
3. Activate in category waves:
   - coffee capsules/beans first
   - coffee machines next
   - small appliances last

## Known risks
- Some rows may still have suspicious pricing and should be manually reviewed before activation.
- Legacy schema drift is possible (`activation_status`, `image_flags`, `image_score` may not exist in all environments); admin actions should use fallback payloads.
- Hard deletes can fail for products linked to order items; fallback path should deactivate instead.
- `images` / `specifications` / `key_features` JSON quality varies by source and should be validated using `import_readiness_audit.json`.

## PDF reference alignment note
The 2026 specialist + small-appliances PDFs align with these category families:
- Coffee
- Coffee Machines
- Small Appliances
- Spare Parts
- Personal Care
- Health Care

No new products should be invented from PDFs; use PDFs only to validate category/spec context for existing CSV rows.
