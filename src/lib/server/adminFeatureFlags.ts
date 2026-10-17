/** Server-respected import/source tooling (mirrors client NEXT_PUBLIC_SHOW_DEV_IMPORT_META). */
export function adminImportSourceFieldsEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_SHOW_DEV_IMPORT_META === 'true'
    || process.env.ADMIN_IMPORT_SOURCE_FIELDS === 'true'
  );
}
