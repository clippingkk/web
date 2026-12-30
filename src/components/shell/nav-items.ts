import type { Route } from 'next'

import {
  AskIcon,
  DiscoverIcon,
  type IconComponent,
  ImportIcon,
  LibraryIcon,
  MeIcon,
} from '@/components/icons'
import { dashHref } from '@/utils/profile.utils'

export type ShellNavSegment = 'home' | 'square' | 'upload' | 'profile'

export type ShellNavItem = {
  key: 'ask' | 'library' | 'square' | 'upload' | 'me'
  icon: IconComponent
  /** The page under `/dash/[userid]`, or null for the chat at `/`. */
  segment: ShellNavSegment | null
}

export const PRIMARY_NAV_ITEMS: readonly ShellNavItem[] = [
  { key: 'ask', icon: AskIcon, segment: null },
  { key: 'library', icon: LibraryIcon, segment: 'home' },
  { key: 'square', icon: DiscoverIcon, segment: 'square' },
  { key: 'upload', icon: ImportIcon, segment: 'upload' },
]

export const MOBILE_NAV_ITEMS: readonly ShellNavItem[] = [
  ...PRIMARY_NAV_ITEMS,
  { key: 'me', icon: MeIcon, segment: 'profile' },
]

export function navHref(item: ShellNavItem, slug: string): Route {
  return item.segment ? dashHref(slug, item.segment) : '/'
}
