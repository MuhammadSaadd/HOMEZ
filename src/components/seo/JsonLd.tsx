/**
 * Emits structured data as raw JSON. React would entity-escape text children (producing invalid
 * JSON-LD), so the payload is serialized here with `<`, `>` and `&` escaped to
 * their \u forms, which keeps product-supplied strings from closing the script element.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export default function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
