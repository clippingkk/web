import { OG, OgFooter, OgFrame, OgLogo, ogStrings } from './og-kit'

/** The site's own card: the brand and what it is for, in English and Chinese. */
function OGImageSite() {
  const en = ogStrings('en')
  const zh = ogStrings('zhCN')
  return (
    <OgFrame>
      <div
        style={{
          display: 'flex',
          flex: 1,
          alignItems: 'center',
          gap: 64,
          paddingBottom: 24,
        }}
      >
        <div
          style={{
            display: 'flex',
            borderRadius: 60,
            border: `1px solid ${OG.line}`,
            boxShadow: '0 24px 48px -16px rgba(28, 26, 23, 0.25)',
          }}
        >
          <OgLogo size={260} />
        </div>
        <div
          style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: 22 }}
        >
          <div style={{ display: 'flex', fontSize: 34, color: OG.accent }}>
            ClippingKK
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 58,
              lineHeight: 1.2,
              color: OG.ink,
            }}
          >
            {en.t('tagline')}
          </div>
          <div style={{ display: 'flex', fontSize: 38, color: OG.ink }}>
            <div
              style={{
                display: 'flex',
                padding: '0 6px',
                backgroundImage: `linear-gradient(transparent 58%, ${OG.marker} 58%)`,
              }}
            >
              {zh.t('tagline')}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 26,
              lineHeight: 1.5,
              color: OG.inkMuted,
            }}
          >
            {en.t('lead')}
          </div>
        </div>
      </div>
      <OgFooter
        left={
          <div style={{ display: 'flex', fontSize: 24, color: OG.inkSubtle }}>
            Kindle · WeRead · AI
          </div>
        }
      />
    </OgFrame>
  )
}

export default OGImageSite
