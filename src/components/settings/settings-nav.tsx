'use client'

import NavTabs from '@annatarhe/lake-ui/nav-tabs'
import {
  Coins,
  CreditCard,
  FileDown,
  type LucideIcon,
  Mail,
  NotebookPen,
  PlugZap,
  SlidersHorizontal,
  UserRound,
  Webhook,
} from 'lucide-react'
import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'

import { useTranslation } from '@/i18n/client'
import { dashHref } from '@/utils/profile.utils'

export type SettingsSectionKey =
  | 'web'
  | 'orders'
  | 'webhooks'
  | 'mcp'
  | 'credits'
  | 'email'
  | 'notes'
  | 'exports'
  | 'account'

/** Settings → each page, in the order the menus list them. */
export const SETTINGS_SECTIONS: {
  key: SettingsSectionKey
  icon: LucideIcon
}[] = [
  { key: 'web', icon: SlidersHorizontal },
  { key: 'orders', icon: CreditCard },
  { key: 'webhooks', icon: Webhook },
  { key: 'mcp', icon: PlugZap },
  { key: 'credits', icon: Coins },
  { key: 'email', icon: Mail },
  { key: 'notes', icon: NotebookPen },
  { key: 'exports', icon: FileDown },
  { key: 'account', icon: UserRound },
]

type SettingsNavProps = {
  slug: string
}

/**
 * A scrolling tab strip on small screens. From `lg` up the workspace menu
 * lists these pages in its Settings layer instead.
 */
function SettingsNav({ slug }: SettingsNavProps) {
  const { t } = useTranslation(undefined, 'settings')
  const segment = useSelectedLayoutSegment() ?? 'web'

  return (
    <div className="no-scrollbar -mx-4 overflow-x-auto px-4 lg:hidden">
      <NavTabs
        aria-label={t('nav.label')}
        variant="pill"
        items={SETTINGS_SECTIONS.map(({ key, icon: Icon }) => ({
          key,
          label: t(`nav.${key}`),
          icon: <Icon className="size-4" aria-hidden="true" />,
          active: segment === key,
          render: <Link href={dashHref(slug, `settings/${key}`)} />,
        }))}
      />
    </div>
  )
}

export default SettingsNav
