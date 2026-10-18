# Personal-care workbook review (`WEB.xlsx`)

Source: `C:\Users\drbbo\Downloads\WEB.xlsx` (11.8 KB, read-only; parsed with the Python standard library).  
Status: **review only**. Nothing was imported, written to Supabase, or shown on the storefront.  
Row numbers below are Excel row numbers (header = row 1, data = rows 2-120).

## 1. What the file contains

- One worksheet, named `PRESONAL CARE ` (typo and trailing space). Columns: `BRAND `, `ITEM `, `DSC `, `PRICE ` (header cells also have trailing spaces).
- **119 data rows**; every row has a brand and a price (all whole numbers, 200-7450, median 825).
- `DSC` (description) is **empty on all 119 rows**. There are no product names, images, stock quantities, categories, specifications, warranty or supplier fields.
- The owner has confirmed that `PRICE` is the **customer selling price**. All 119 rows have a price; the workbook still does not say whether the price is tax-inclusive, when it was approved, or when it expires.
- This is a **personal-care price list only**. It says nothing about Coffee, Kitchen, Small Appliances, Health Care or Spare Parts, so those departments are unconfirmed rather than known to be empty.

### Brands as written

| Brand in file | Rows | Proposed display name | Price range (EGP) | Note |
|---|---|---|---|---|
| VGR | 84 | VGR | 225-3100 (median 737) | 84 rows; all models are `V-###` codes |
| PHILIPS | 13 | Philips | 850-4050 (median 2250) |  |
| BRAUN | 9 | Braun | 1350-7450 (median 2100) |  |
| MOHAIR | 5 | Mohair (unverified) | 200-650 (median 350) | Brand spelling unverified |
| BABYLESS | 3 | BaByliss | 1900-2650 (median 2100) | Misspelling of BaByliss. The code lists "Babyliss" (`src/lib/brands.ts`, unused); confirm the display spelling. |
| TORNADO | 3 | Tornado | 900-1150 (median 1075) | 3 rows have **no model** |
| AKITZ | 1 | Akitz (unverified) | 2650-2650 (median 2650) | Brand not recognised; model `LESS` is not a model code |
| TORANDO | 1 | Tornado | 950-950 (median 950) | Probable typo of TORNADO (row 115, **no model**) |

Brand normalisation is limited to the two cases that are unambiguous from the sheet itself: **BABYLESS -> BaByliss** and **TORANDO -> Tornado**. Even for those, confirm the exact customer-facing spelling before import.

## 2. Duplicates and conflicts

### Exact duplicates (same brand, model and price)

- **VGR V-318**: rows 41, 71 are identical (575) -> keep one record, drop the rest.
- **VGR V-335**: rows 63, 68 are identical (900) -> keep one record, drop the rest.

### Conflicting records (same brand and model, different price)

- **VGR V-102**: row 55 = 750, row 69 = 757. The 7 EGP gap looks like a typing error; row 70 (V-316) is also 757, so one of the two 757 prices may have been copied.
- **VGR V-335**: row 63 = 900, row 68 = 900, row 78 = 225. Rows 63 and 68 are identical; row 78 (225) conflicts. 225 is also the price of V-375 (row 73), so row 78 may be a mis-keyed model, but this is a hypothesis only.
- **VGR V-413**: row 99 = 875, row 110 = 750. A 125 EGP gap could be two variants sold under one code, or a price change. Not resolvable from the sheet.

V-212 (row 34) and V-212PRO (row 35) are different model codes and are treated as **separate SKUs**, not duplicates. Likewise V-886T (row 46) and V-406D (row 113) are kept as written.

### Other invalid or doubtful fields

- **No model number** (4 rows): row 28 (TORNADO, 900), row 29 (TORNADO, 1075), row 30 (TORNADO, 1150), row 115 (TORANDO, 950). These cannot be identified and must not be imported.
- **Row 27 (AKITZ / `LESS`)**: `LESS` is not a model code; brand unverified.
- **Row 32 (VGR / `V-71`)**: two digits where every other VGR code has three (`V-###`). Do not "fix" it to V-071; confirm with the supplier.
- **Row 120 (MOHAIR / `X6`)**: breaks the `MO####` pattern used by the other four MOHAIR rows.
- **Price column**: confirmed by the owner as the customer selling price. Currency is treated as EGP from the project context. Tax treatment, approval date and update cadence remain unknown, so prices stay draft until the owner approves the import batch.

### Record counts

| Measure | Count |
|---|---|
| Data rows | 119 |
| Rows with a model number | 115 |
| Distinct brand + model keys | 110 |
| Redundant rows from exact duplicates | 2 (V-318 row 71; V-335 row 68) |
| Keys with conflicting prices | 3 (V-102, V-335, V-413) |
| Rows without a model (unusable) | 4 |
| **Candidate SKUs after cleanup** | **110** distinct keys; 3 of them have a price conflict to resolve |

## 3. Proposed taxonomy

Personal Care already exists as a department, and `src/lib/catalog/canonicalTaxonomy.ts` already defines these child shelves: Hair Dryers, Hair Stylers, Hair Straighteners, Trimmers, Shavers, Epilators, IPL Devices, Grooming Kits, Men Grooming, Women Personal Care, Oral Care. No new structure is required.

Proposed customer-facing groups for this inventory, mapped onto the existing children:

| Group | Existing child shelves | Identified from the sheet |
|---|---|---|
| Shaving | Shavers | 1 (tentative) |
| Trimming | Trimmers, Grooming Kits | 9 (tentative) |
| Hair removal | Epilators, IPL Devices | 7 (tentative) |
| Hair styling | Hair Dryers, Hair Straighteners, Hair Stylers | 5 (tentative) |
| Accessories | (none yet) | 0. No accessory SKU can be identified from the sheet; add the group only when accessory products exist |
| **Needs identification** | n/a | **97** rows |

**Basis and limits.** Assignments below come only from the *model-code family prefix* (for example `MGK` or `HC` for Braun and Philips) and are **tentative**. They are not confirmed product identifications: no product names, specifications or descriptions may be written from them. Confirm each against the manufacturer or supplier catalogue before use. The 84 VGR rows, all MOHAIR, TORNADO and AKITZ rows, and Philips HB8230, HB8204 and AS200E cannot be placed from their codes at all.

| Group | Brand | Models (row) | Basis |
|---|---|---|---|
| Hair removal | Braun | FS1000 (6) | FS prefix (facial epilator family) |
| Hair removal | Braun | SE3000 (2), SE3032 (3), SE7041 (4), SES9341 (5) | SE/SES prefix (epilator family) |
| Hair removal | Philips | BRE710 (21), BRE224 (22) | BRE prefix (epilator family), lower confidence |
| Hair styling | BaByliss | ST395E (26) | ST prefix (straightener family) |
| Hair styling | BaByliss | 6704E (24), 6709DE (25) | numeric prefix (dryer family), lower confidence |
| Hair styling | Philips | BHD170 (13) | BHD prefix (hair dryer family) |
| Hair styling | Philips | BHS375 (14) | BHS prefix (straightener family) |
| Shaving | Philips | QP210 (15) | QP2xx prefix (OneBlade family; shaves and trims) |
| Trimming | Braun | MGK7490 (7), AIO3540 (8), MGK3410 (9), MGK7331 (10) | MGK / AIO prefix (grooming-kit / all-in-one trimmer family) |
| Trimming | Philips | BG5020 (18) | BG prefix (body groomer family) |
| Trimming | Philips | HC3505 (16), HC3620 (17) | HC prefix (hair clipper family) |
| Trimming | Philips | MG5920 (19), MG5720 (20) | MG prefix (multigroom family) |

### Needs manual identification

- **Philips** (PHILIPS): row 11 `HB8230`, row 12 `HB8204`, row 23 `AS200E`.
- **Akitz (unverified)** (AKITZ): row 27 `LESS`.
- **Tornado** (TORNADO): row 28 `(none)`, row 29 `(none)`, row 30 `(none)`.
- **VGR**: 84 rows, rows 31-114 (all `V-###` codes; the file gives no product type).
- **Tornado** (TORANDO): row 115 `(none)`.
- **Mohair (unverified)** (MOHAIR): row 116 `MO7163`, row 117 `MO7071`, row 118 `MO7123`, row 119 `MO7183`, row 120 `X6`.

## 4. Confirmations required before any import

1. Confirm whether the customer selling prices include tax, who approves them for publication, and how often they must be refreshed. The column's purpose is no longer open: it is the customer selling price.
2. Resolve the price conflicts: V-102 (750 vs 757), V-335 (900 / 900 / 225), V-413 (875 vs 750). Confirm whether any are separate variants.
3. A supplier or manufacturer product list (names, product type, key specs) for the 97 unidentified rows, especially the 84 VGR codes. Without it they cannot be categorised, named or described.
4. Model numbers for the 4 Tornado rows (28-30, 115), confirmation that TORANDO means Tornado, and a real model for Akitz (row 27).
5. Correct spelling and identity of the brands: BaByliss, Akitz, Mohair, VGR.
6. Stock quantities and availability, and whether each model is actually carried (the sheet is a price list, not a stock list).
7. Product photos and the right to use them (the sheet supplies none; none may be invented or copied from other sites without permission).
8. Warranty and delivery terms per brand. None are in the file and none should be displayed until supplied.
9. Whether other departments (Coffee, Kitchen, Small Appliances, Health Care, Spare Parts) have stock. Each likely needs its own workbook.

## 5. Initial 12-product pilot

`catalog/pilot-12.json` contains 12 draft records from rows 5-8, 13-14, 18-21, 24 and 26. It
includes original bilingual names and descriptions, workbook selling prices, model-level references,
image-rights status and explicit uncertainties.

- Exact model confirmed from manufacturer or exact retail evidence: FS1000, SES9341, MGK7490,
  AIO3540, 6704E and ST395E.
- Base model confirmed but the regional bundle suffix must be checked on the physical stock: BRE710,
  BHD170, BHS375, BG5020 and MG5920.
- MG5720 is deliberately marked `ambiguous_suffix` because official `/13`, `/15` and `/90` bundles
  differ.
- All 12 remain `draft`; stock is unknown and no image has cleared usage rights. Retailer images and
  descriptions were not copied.

## 6. Recommended import shape for later (not implemented)

A staged, reviewable path that works for every future spreadsheet:

1. Parse the workbook to normalised JSON/CSV (brand, model, price, source row) with the cleanup above applied and every unresolved item flagged `needs_review`.
2. A person resolves the flags; only rows with brand + model + approved price + identified product type (+ image, later) move on.
3. Import into staging with `client_approved = false` (existing flag), then approve per product in the admin. The storefront already hides unapproved rows.
4. Department and shelf come from `category_parent` and `subcategory` using the canonical taxonomy, so a new workbook needs no storefront code change.
