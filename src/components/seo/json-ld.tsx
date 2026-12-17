import { serializeJsonLd } from '@/lib/structured-data'

/** schema.org structured data for search engines (src/lib/structured-data.ts). */
export default function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // Escaped by serializeJsonLd: no `<` survives into the script.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}
