import {
  clampText,
  fitText,
  OG,
  OgAvatar,
  OgCover,
  OgFooter,
  OgFrame,
  type OgLanguage,
  ogStrings,
} from './og-kit'

export type OgBookProps = {
  book: { title: string; author?: string | null; cover: string | null }
  reader: { name: string; avatar: string | null }
  highlights: number
  /** One of the reader's public highlights from the book, if any. */
  excerpt: string | null
  language: OgLanguage
}

/** A book on a reader's shelf: the cover, the book, and a passage from it. */
function OGImageBook({
  book,
  reader,
  highlights,
  excerpt,
  language,
}: OgBookProps) {
  const { t, count } = ogStrings(language)
  const title = fitText(
    book.title,
    { width: 740, height: 150, lineHeight: 1.25 },
    [60, 52, 44, 38]
  )
  const stat = count('highlights', highlights)
  return (
    <OgFrame>
      <div style={{ display: 'flex', flex: 1, gap: 56, paddingBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <OgCover
            src={book.cover}
            title={book.title}
            width={262}
            height={378}
          />
        </div>
        <div
          style={{
            display: 'flex',
            flex: 1,
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <OgAvatar src={reader.avatar} name={reader.name} size={36} />
            <div style={{ fontSize: 24, color: OG.inkMuted }}>
              {t('fromShelf', { name: reader.name })}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: title.size,
              lineHeight: 1.25,
              color: OG.ink,
            }}
          >
            {title.text}
          </div>
          {book.author ? (
            <div style={{ display: 'flex', fontSize: 28, color: OG.inkMuted }}>
              {clampText(book.author, 40)}
            </div>
          ) : null}
          {excerpt ? (
            <div
              style={{
                display: 'flex',
                marginTop: 8,
                paddingLeft: 20,
                borderLeft: `6px solid ${OG.marker}`,
                fontSize: 26,
                lineHeight: 1.5,
                color: OG.inkMuted,
              }}
            >
              {clampText(excerpt, 72)}
            </div>
          ) : null}
        </div>
      </div>
      <OgFooter
        left={
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <div style={{ fontSize: 40, color: OG.accent }}>{stat.value}</div>
            <div style={{ fontSize: 24, color: OG.inkMuted }}>{stat.noun}</div>
          </div>
        }
      />
    </OgFrame>
  )
}

export default OGImageBook
