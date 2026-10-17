# Graph Report - Website  (2026-06-18)

## Corpus Check
- 287 files · ~2,863,882 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1465 nodes · 2863 edges · 55 communities detected
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 309 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]
- [[_COMMUNITY_Community 20|Community 20]]
- [[_COMMUNITY_Community 21|Community 21]]
- [[_COMMUNITY_Community 22|Community 22]]
- [[_COMMUNITY_Community 23|Community 23]]
- [[_COMMUNITY_Community 24|Community 24]]
- [[_COMMUNITY_Community 25|Community 25]]
- [[_COMMUNITY_Community 26|Community 26]]
- [[_COMMUNITY_Community 27|Community 27]]
- [[_COMMUNITY_Community 28|Community 28]]
- [[_COMMUNITY_Community 29|Community 29]]
- [[_COMMUNITY_Community 30|Community 30]]
- [[_COMMUNITY_Community 31|Community 31]]
- [[_COMMUNITY_Community 32|Community 32]]
- [[_COMMUNITY_Community 33|Community 33]]
- [[_COMMUNITY_Community 34|Community 34]]
- [[_COMMUNITY_Community 35|Community 35]]
- [[_COMMUNITY_Community 36|Community 36]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 38|Community 38]]
- [[_COMMUNITY_Community 39|Community 39]]
- [[_COMMUNITY_Community 40|Community 40]]
- [[_COMMUNITY_Community 41|Community 41]]
- [[_COMMUNITY_Community 42|Community 42]]
- [[_COMMUNITY_Community 43|Community 43]]
- [[_COMMUNITY_Community 44|Community 44]]
- [[_COMMUNITY_Community 45|Community 45]]
- [[_COMMUNITY_Community 46|Community 46]]
- [[_COMMUNITY_Community 47|Community 47]]
- [[_COMMUNITY_Community 48|Community 48]]
- [[_COMMUNITY_Community 49|Community 49]]
- [[_COMMUNITY_Community 50|Community 50]]
- [[_COMMUNITY_Community 51|Community 51]]
- [[_COMMUNITY_Community 52|Community 52]]
- [[_COMMUNITY_Community 53|Community 53]]
- [[_COMMUNITY_Community 57|Community 57]]

## God Nodes (most connected - your core abstractions)
1. `getAdminServiceSupabase()` - 46 edges
2. `parseJsonBody()` - 33 edges
3. `rejectAdminMutationIfInvalid()` - 32 edges
4. `isDeniedPublicBrand()` - 26 edges
5. `isAdminRequestAuthorized()` - 24 edges
6. `showMessage()` - 22 edges
7. `publicBrandLabel()` - 22 edges
8. `normalizeSearchText()` - 21 edges
9. `guardRateLimitedApi()` - 20 edges
10. `main()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `main()` --calls--> `resolveStorefrontPrimaryImageUrl()`  [INFERRED]
  scripts\import-briva-elalfy-images.ts → src\lib\storefrontNormalize.ts
- `main()` --calls--> `downloadImage()`  [INFERRED]
  scripts\import-elalfy-products.ts → src\lib\import\raya\images.ts
- `main()` --calls--> `uploadBufferElalfyImport()`  [INFERRED]
  scripts\import-elalfy-products.ts → src\lib\import\raya\images.ts
- `normNameCat()` --calls--> `normalizeSearchText()`  [INFERRED]
  scripts\qa-catalog-expansion.ts → src\lib\catalog\smartSearch.ts
- `specsStatus()` --calls--> `hasAny()`  [INFERRED]
  scripts\catalog\multi-image.ts → src\lib\catalog\categoryNormalizer.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (70): POST(), POST(), POST(), safeSegment(), sniffRaster(), POST(), GET(), POST() (+62 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (76): fetchAllSlim(), GET(), categoryBlob(), collapseBrandSynonymsForSearch(), collapseSearchWhitespace(), compareSmartSearchProducts(), computeSmartSearchScore(), computeSmartSearchScoreWithVariants() (+68 more)

### Community 2 - "Community 2"
Cohesion: 0.04
Nodes (54): toggleActive(), aggregateOrderItemsByProduct(), asNumber(), asString(), buildCatalogCategoryFolder(), buildExpectedImageFilename(), canActivateProduct(), deriveCustomerProfiles() (+46 more)

### Community 3 - "Community 3"
Cohesion: 0.05
Nodes (53): inferBrandFromTitle(), widenArabic(), applySidebarProductFilters(), matchesRetailChildShelf(), matchesRetailParentShelf(), adminChildOptionsForParent(), productMatchesCanonicalChild(), productMatchesCanonicalParent() (+45 more)

### Community 4 - "Community 4"
Cohesion: 0.07
Nodes (59): sleep(), exportProducts(), exportProductsToFile(), absoluteUrl(), baseProduct(), bestNameCandidate(), canonicalSlug(), cleanProductName() (+51 more)

### Community 5 - "Community 5"
Cohesion: 0.07
Nodes (54): cafelaxCategoryToStore(), cafelaxCollectionUrl(), neutralDescription(), normalizeCafelaxName(), parsePrice(), fetchRayaProductDetail(), parseRayaDescriptionSpecs(), pickBrandModel() (+46 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (53): choose(), clean(), hasAny(), normalizeCatalogCategory(), productMatchesCategorySlug(), slugifyCatalogSegment(), canonicalizeElalfyProductUrl(), classifyElalfyProduct() (+45 more)

### Community 7 - "Community 7"
Cohesion: 0.07
Nodes (29): isCoffeeBeansOrCapsulesProduct(), isCoffeeMachineProduct(), normalizedCoffeeFamily(), useCart(), asBoolean(), asNumber(), asString(), buildCartOptions() (+21 more)

### Community 8 - "Community 8"
Cohesion: 0.08
Nodes (37): main(), parseEnvLocal(), urlStem(), approxPublicSafe(), asBool(), escapeIlike(), main(), parseArg() (+29 more)

### Community 9 - "Community 9"
Cohesion: 0.08
Nodes (31): buildProfessionalHeroSlides(), buildConversionHomeSections(), childLabels(), fetchHomepageMerchandisingProducts(), hasChild(), hasKnownBrand(), isAirFryCooking(), isCoffeeBeansOrCapsules() (+23 more)

### Community 10 - "Community 10"
Cohesion: 0.1
Nodes (30): handleFileChange(), insertProductRowFlexible(), rowToInsertPayload(), runImport(), slugifyCategory(), asNum(), buildCleanupPlan(), buildImportReadinessAudit() (+22 more)

### Community 11 - "Community 11"
Cohesion: 0.13
Nodes (32): canonicalizeChild(), classifyProductToTaxonomy(), cleanBlob(), coerceNoParentChildEqual(), mappedChildForCoffeeMachines(), mergeText(), normalizeCategoryLabel(), normalizeChildUnderParent() (+24 more)

### Community 12 - "Community 12"
Cohesion: 0.12
Nodes (31): argFlag(), asIso(), auditRows(), buildStorageRefs(), decodePathPart(), deletionCandidates(), downloadObject(), duplicateRows() (+23 more)

### Community 13 - "Community 13"
Cohesion: 0.18
Nodes (24): categoryBrandSuspicious(), classify(), cleanBrand(), dedupeKey(), description(), imageBackgroundMode(), imageExists(), imageFlags() (+16 more)

### Community 14 - "Community 14"
Cohesion: 0.21
Nodes (23): bucketsForRow(), buildCategoryArchive(), buildProductArchive(), canonBrand(), canonSetFromList(), catBlob(), catIsAirConditioner(), catIsHealthCare() (+15 more)

### Community 15 - "Community 15"
Cohesion: 0.18
Nodes (21): detectImageFlags(), isApprovedImageSource(), isModelSuspicious(), isPriceCorrupted(), qualifyActivationStatus(), qualifySpecsStatus(), scoreImage(), validatePrice() (+13 more)

### Community 16 - "Community 16"
Cohesion: 0.16
Nodes (21): imageExists(), imageFileTitle(), increment(), isBadName(), localImagePath(), main(), normalize(), parseCsv() (+13 more)

### Community 17 - "Community 17"
Cohesion: 0.14
Nodes (17): AdminPage(), isValidAdminSessionTokenEdge(), signingSecretUtf8(), signSessionHex(), adminDashboardPublicPath(), adminLoginPublicPath(), getAdminAppBasePath(), getPublicAdminBasePath() (+9 more)

### Community 18 - "Community 18"
Cohesion: 0.19
Nodes (17): POST(), GET(), areAdminCredentialsValid(), getAdminSessionToken(), getExpectedAdminCredentials(), isValidAdminSessionToken(), requireSigningSecret(), safeEqualConstTime() (+9 more)

### Community 19 - "Community 19"
Cohesion: 0.2
Nodes (21): buildTokenProductIndex(), extractArabicName(), extractFilenameTokens(), extractModels(), extractProductModelIndexTokens(), extractSkus(), fuzzyStemToProductConfidence(), hasGoodExistingImage() (+13 more)

### Community 20 - "Community 20"
Cohesion: 0.31
Nodes (18): bucketsForRow(), canonicalBrand(), canonSetFromRawList(), evaluateProductHit(), fullTaxonomyBlob(), isCoffeeMachinesTaxonomy(), isCoffeeNotMachines(), isHealthCareTaxonomy() (+10 more)

### Community 21 - "Community 21"
Cohesion: 0.22
Nodes (17): activationStatus(), collectImageCandidates(), hasWeakDescription(), imageFlags(), isSimpleAccessoryOrCoffee(), localImageExists(), localImagePath(), main() (+9 more)

### Community 22 - "Community 22"
Cohesion: 0.23
Nodes (16): compatibility(), description(), enrich(), imageFlags(), inferSpecifications(), isBadTitle(), isPlaceholderImage(), keyFeatures() (+8 more)

### Community 23 - "Community 23"
Cohesion: 0.26
Nodes (14): appendCorrectionNote(), conservativeFallback(), fetchAll(), isInquiryOnly(), isMissingPrice(), key(), main(), median() (+6 more)

### Community 24 - "Community 24"
Cohesion: 0.17
Nodes (7): asBoolean(), asNumber(), asString(), fetchProductById(), normalizeProduct(), parseSpecs(), slugify()

### Community 25 - "Community 25"
Cohesion: 0.27
Nodes (13): buildDisplayName(), dedupeKey(), extractArabicPrefix(), extractModelTokens(), inferBrand(), main(), mimeForExt(), parseArgs() (+5 more)

### Community 26 - "Community 26"
Cohesion: 0.36
Nodes (10): brand_guess(), category_guess(), load_pipeline_rows(), main(), mark_possible_duplicates(), merge_catalog(), model_guess(), parse_bullet_sources() (+2 more)

### Community 27 - "Community 27"
Cohesion: 0.42
Nodes (10): buildPayload(), fallbackKey(), hasValue(), lower(), main(), modelKey(), parseEnvLocal(), preferExisting() (+2 more)

### Community 28 - "Community 28"
Cohesion: 0.27
Nodes (6): asBoolean(), asNumber(), asString(), isCategoryVisible(), normalizeCategory(), slugify()

### Community 29 - "Community 29"
Cohesion: 0.27
Nodes (4): countBy(), fetchAll(), main(), parseEnvLocal()

### Community 30 - "Community 30"
Cohesion: 0.4
Nodes (9): asNumber(), buildMatch(), fetchAllProducts(), hasText(), main(), parseArgs(), parseEnvLocal(), probeColumns() (+1 more)

### Community 31 - "Community 31"
Cohesion: 0.56
Nodes (9): checkDirectQueryStar(), checkEndpointReturns401(), checkOrdering(), checkStatusAll(), checkStatusPublicLive(), fail(), main(), parseEnvLocal() (+1 more)

### Community 32 - "Community 32"
Cohesion: 0.44
Nodes (9): checkBrandQuality(), checkCatalogIndex(), checkHomepageFetchSize(), checkNoDuplicateBrands(), checkProductsByIds(), fail(), main(), parseEnvLocal() (+1 more)

### Community 33 - "Community 33"
Cohesion: 0.4
Nodes (5): isCoffeeCornerCategory(), isHomeEssentialCategory(), isSmallApplianceCategory(), isSparePartsCategory(), slugNorm()

### Community 34 - "Community 34"
Cohesion: 0.42
Nodes (8): extractStoragePrefix(), fetchAllProducts(), listImagesInFolder(), main(), parseArgs(), parseEnvLocal(), publicUrlsForPrefix(), tableExists()

### Community 35 - "Community 35"
Cohesion: 0.42
Nodes (7): buildActivationPayload(), coffeeVerticalOk(), isLikelyBrivaRow(), main(), nameBlob(), parseEnvLocal(), s()

### Community 36 - "Community 36"
Cohesion: 0.33
Nodes (6): byKeyCount(), main(), parseEnvLocal(), s(), shortNote(), yesNo()

### Community 37 - "Community 37"
Cohesion: 0.47
Nodes (6): generateMetadata(), absoluteImage(), buildProductDescription(), buildProductTitle(), fetchProductMetaForSeo(), stripNoise()

### Community 38 - "Community 38"
Cohesion: 0.46
Nodes (7): fetchAll(), isBadOrPlaceholderImage(), isManualProtect(), main(), parseArgs(), parseEnvLocal(), trimImage()

### Community 39 - "Community 39"
Cohesion: 0.46
Nodes (7): deterministicStock(), fetchAllProducts(), isActive(), main(), parseArgs(), parseEnvLocal(), stockValue()

### Community 40 - "Community 40"
Cohesion: 0.62
Nodes (6): isRayaRow(), main(), matchesLegacyApplianceOrDemo(), parseEnvLocal(), rowNeedsDeactivation(), s()

### Community 41 - "Community 41"
Cohesion: 0.52
Nodes (6): countChild(), countParent(), fetchActive(), main(), pairsParentChild(), parseEnvLocal()

### Community 42 - "Community 42"
Cohesion: 0.52
Nodes (6): buildCleanName(), isGenericName(), main(), parseArgs(), parseEnvLocal(), toCsv()

### Community 43 - "Community 43"
Cohesion: 0.29
Nodes (2): CartProvider(), LanguageProvider()

### Community 44 - "Community 44"
Cohesion: 0.47
Nodes (3): fetchAll(), main(), parseEnvLocal()

### Community 45 - "Community 45"
Cohesion: 0.7
Nodes (4): fetchAll(), main(), parseArgs(), parseEnvLocal()

### Community 46 - "Community 46"
Cohesion: 0.7
Nodes (4): collectCounts(), exactCount(), main(), parseEnvLocal()

### Community 47 - "Community 47"
Cohesion: 0.7
Nodes (4): fail(), main(), parseEnvLocal(), pass()

### Community 48 - "Community 48"
Cohesion: 0.7
Nodes (4): class_from_name(), main(), regenerate_reports(), write_csv()

### Community 49 - "Community 49"
Cohesion: 0.7
Nodes (4): load(), main(), regenerate_reports(), write_csv()

### Community 50 - "Community 50"
Cohesion: 0.67
Nodes (2): fetchHtml(), main()

### Community 51 - "Community 51"
Cohesion: 0.67
Nodes (2): main(), parseEnvLocal()

### Community 52 - "Community 52"
Cohesion: 0.83
Nodes (3): main(), regenerate_reports(), write_csv()

### Community 53 - "Community 53"
Cohesion: 1.0
Nodes (2): main(), parseEnvLocal()

### Community 57 - "Community 57"
Cohesion: 0.67
Nodes (1): main()

## Knowledge Gaps
- **Thin community `Community 43`** (7 nodes): `AdminLayout()`, `CartProvider()`, `LanguageProvider()`, `layout.tsx`, `layout.tsx`, `LanguageContext.tsx`, `StoreLayout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 50`** (4 nodes): `abs()`, `fetchHtml()`, `main()`, `audit-2b-kitchen-products.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 51`** (4 nodes): `main()`, `parseEnvLocal()`, `toText()`, `debug-ui-product-shape.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 53`** (3 nodes): `main()`, `parseEnvLocal()`, `apply-spare-import-visibility.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 57`** (3 nodes): `main()`, `tmp_validate_seed.js`, `tmp_validate_seed.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `formatPrice()` connect `Community 7` to `Community 0`, `Community 2`, `Community 10`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Why does `resolveStorefrontPrimaryImageUrl()` connect `Community 8` to `Community 1`, `Community 35`, `Community 5`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Why does `rowIsStorefrontPublicVisible()` connect `Community 1` to `Community 0`, `Community 8`, `Community 3`, `Community 7`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Are the 21 inferred relationships involving `getAdminServiceSupabase()` (e.g. with `GET()` and `POST()`) actually correct?**
  _`getAdminServiceSupabase()` has 21 INFERRED edges - model-reasoned connections that need verification._
- **Are the 13 inferred relationships involving `parseJsonBody()` (e.g. with `POST()` and `PATCH()`) actually correct?**
  _`parseJsonBody()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Are the 15 inferred relationships involving `rejectAdminMutationIfInvalid()` (e.g. with `POST()` and `PATCH()`) actually correct?**
  _`rejectAdminMutationIfInvalid()` has 15 INFERRED edges - model-reasoned connections that need verification._
- **Are the 11 inferred relationships involving `isDeniedPublicBrand()` (e.g. with `shouldHideByBrand()` and `main()`) actually correct?**
  _`isDeniedPublicBrand()` has 11 INFERRED edges - model-reasoned connections that need verification._