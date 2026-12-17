import {
  clampText,
  OG,
  OgAvatar,
  OgFooter,
  OgFrame,
  type OgLanguage,
  ogStrings,
} from './og-kit'

export type OgProfileProps = {
  reader: { name: string; avatar: string | null; bio?: string | null }
  highlights: number
  books: number
  since: number | null
  /** The reader's newest public highlight, if any. */
  excerpt: { content: string; book: string } | null
  language: OgLanguage
}

function Stat({ value, noun }: { value: string; noun: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
      <div style={{ fontSize: 44, color: OG.ink }}>{value}</div>
      <div style={{ fontSize: 24, color: OG.inkMuted }}>{noun}</div>
    </div>
  )
}

/** A reader: who they are, how much they keep, and one passage they kept. */
function OGImageProfile(props: OgProfileProps) {
  const { reader, highlights, books, since, excerpt, language } = props
  const { t, count } = ogStrings(language)
  return (
    <OgFrame>
      <div
        style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: 30 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 36 }}>
          <OgAvatar src={reader.avatar} name={reader.name} size={150} />
          <div
            style={{
              display: 'flex',
              flex: 1,
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 64,
                lineHeight: 1.15,
                color: OG.ink,
              }}
            >
              {clampText(reader.name, 24)}
            </div>
            {reader.bio ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: 28,
                  lineHeight: 1.45,
                  color: OG.inkMuted,
                }}
              >
                {clampText(reader.bio, 70)}
              </div>
            ) : since ? (
              <div
                style={{ display: 'flex', fontSize: 28, color: OG.inkMuted }}
              >
                {t('readingSince', { year: since })}
              </div>
            ) : null}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 48 }}>
          <Stat {...count('highlights', highlights)} />
          <Stat {...count('books', books)} />
        </div>
        {excerpt ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingLeft: 22,
              borderLeft: `6px solid ${OG.marker}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 30,
                lineHeight: 1.5,
                color: OG.ink,
              }}
            >
              {clampText(excerpt.content, 120)}
            </div>
            {excerpt.book ? (
              <div
                style={{ display: 'flex', fontSize: 22, color: OG.inkSubtle }}
              >
                {clampText(excerpt.book, 40)}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <OgFooter />
    </OgFrame>
  )
}

export default OGImageProfile
