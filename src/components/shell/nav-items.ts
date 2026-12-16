import {
  BookOpen,
  LayoutGrid,
  type LucideIcon,
  Sparkles,
  Upload,
  UserRound,
} from 'lucide-react'
import type { Route } from 'next'

import { dashHref } from '@/utils/profile.utils'

export type ShellNavSegment = 'home' | 'square' | 'upload' | 'profile'

export type ShellNavItem = {
  key: 'ask' | 'library' | 'square' | 'upload' | 'me'
  icon: LucideIcon
  /** The page under `/dash/[userid]`, or null for the chat at `/`. */
  segment: ShellNavSegment | null
}

export const PRIMARY_NAV_ITEMS: readonly ShellNavItem[] = [
  { key: 'ask', icon: Sparkles, segment: null },
  { key: 'library', icon: BookOpen, segment: 'home' },
  { key: 'square', icon: LayoutGrid, segment: 'square' },
  { key: 'upload', icon: Upload, segment: 'upload' },
]

export const MOBILE_NAV_ITEMS: readonly ShellNavItem[] = [
  ...PRIMARY_NAV_ITEMS,
  { key: 'me', icon: UserRound, segment: 'profile' },
]

export function navHref(item: ShellNavItem, slug: string): Route {
  return item.segment ? dashHref(slug, item.segment) : '/'
}
