/**
 * Feature bullets on the pricing cards. The strings live in
 * `src/locales/{en,zhCN,ko}/pricing.json` and describe what the server
 * actually enforces: unlimited highlights for everyone, webhooks for
 * Premium, a short public RSS feed for everyone and a longer one for
 * Premium. MCP is not Premium-gated. Premium's AI leads its card as a
 * callout (`plan.premium.ai`), so it is not in this list.
 */
export const FREE_FEATURES = [
  'highlights',
  'rss',
  'mcp',
  'books',
  'web',
  'widget',
  'privacy',
  'support',
] as const

export const PREMIUM_FEATURES = [
  'highlights',
  'rssExtended',
  'webhooks',
  'mcp',
  'books',
  'web',
  'widget',
  'privacy',
  'prioritySupport',
] as const
