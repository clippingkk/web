import {
  fitText,
  OG,
  OgAvatar,
  OgBrand,
  OgCover,
  OgFrame,
  type OgLanguage,
  ogStrings,
} from './og-kit'

export type OgClippingProps = {
  content: string
  book: { title: string; author?: string | null; cover: string | null }
  reader: { name: string; avatar: string | null }
  language: OgLanguage
}

/** A shared highlight: the passage first, then its book and who kept it. */
function OGImageClipping({ content, book, reader, language }: OgClippingProps) {
  const { t } = ogStrings(language)
  const quote = fitText(
    content,
    { width: 1000, height: 290, lineHeight: 1.55 },
    [54, 48, 42, 38, 34, 30]
  )
  return (
    <OgFrame>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <OgAvatar src={reader.avatar} name={reader.name} size={48} />
        <div style={{ fontSize: 26, color: OG.inkMuted }}>
          {t('highlightedBy', { name: reader.name })}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            display: 'flex',
            height: 52,
            fontSize: 120,
            lineHeight: 1,
            color: OG.accent,
          }}
        >
          “
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: quote.size,
            lineHeight: 1.55,
            color: OG.ink,
          }}
        >
          {quote.text}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: `1px solid ${OG.line}`,
          paddingTop: 22,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <OgCover src={book.cover} title={book.title} width={52} height={74} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', fontSize: 30, color: OG.ink }}>
              {book.title.length > 34
                ? `${book.title.slice(0, 33)}…`
                : book.title}
            </div>
            {book.author ? (
              <div
                style={{ display: 'flex', fontSize: 22, color: OG.inkSubtle }}
              >
                {book.author.length > 48
                  ? `${book.author.slice(0, 47)}…`
                  : book.author}
              </div>
            ) : null}
          </div>
        </div>
        <OgBrand size={40} />
      </div>
    </OgFrame>
  )
}

export default OGImageClipping
