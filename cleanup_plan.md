# Cleanup Plan

## SAFE_TO_DELETE
- None identified with high confidence in current pass.

## SAFE_TO_ARCHIVE
- `scripts/catalog/data/coffee-image-sourcing-report.md`  
  Reason: superseded by local-asset workflow and master-level reports.
- `scripts/catalog/data/coffee-image-manual-worklist.md`  
  Reason: superseded by `scripts/catalog/data/coffee-image-local-map.md` and root `products_needing_images.md`.

## KEEP
- All files under `data/import/final/` (current pipeline outputs)
- All category product files under `scripts/catalog/data/*.ts`
- Rebuild/quality/type scripts under `scripts/catalog/`
- New master catalog outputs at repo root

## UNCERTAIN
- `data/import/final/rejected/*.csv`  
  Reason: potentially still useful for audit and rollback.
