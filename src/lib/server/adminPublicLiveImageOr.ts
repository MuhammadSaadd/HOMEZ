/**
 * PostgREST fragment for admin catalog `status=public_live`: product has displayable art
 * aligned with `resolveStorefrontPrimaryImageUrl` for DB-representable columns.
 *
 * Covers: non-blank `image`, non-blank `image_url`, non-empty `images` JSON/text array
 * (not `[]` / not empty string). Separate `gallery*` columns are not assumed to exist.
 */

export const ADMIN_PUBLIC_LIVE_HAS_IMAGE_OR =
  [
    'and(image.not.is.null,image.neq.)',
    'and(image_url.not.is.null,image_url.neq.)',
    /** Any non-null `images` cell that is not the empty-array literal (covers JSON/text []). */
    'and(images.not.is.null,images.neq.[])',
  ].join(',');
