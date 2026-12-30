'use client'

import LogoMark from '@/components/shell/logo-mark'
import { useTranslation } from '@/i18n/client'

/** Between the question and the first word: the logo's band runs. */
function Thinking() {
  const { t } = useTranslation(undefined, 'chat')
  return (
    <span className="text-lake-fg-muted inline-flex items-center gap-3 text-sm">
      <LogoMark className="h-5" state="working" />
      {t('thread.thinking')}
    </span>
  )
}

export default Thinking
