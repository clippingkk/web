import { z } from 'zod'

const optionalUrl = z.string().url().optional().or(z.literal(''))

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  QUEUE_REDIS_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().default(''),
  LEGACY_AUTH_ENABLED: z.enum(['0', '1']).default('0'),
  DB_SCHEMA_CHECK: z.enum(['0', '1']).default('1'),
  GATE_BASE_URL: z
    .string()
    .url()
    .default(
      process.env.NODE_ENV === 'production'
        ? 'https://evonia-gate.annatarhe.com'
        : 'http://localhost:3621'
    ),
  GATE_CLIENT_ID: z.string().default(''),
  GATE_CLIENT_SECRET: z.string().default(''),
  GATE_NATIVE_CLIENT_ID: z.string().default(''),
  GATE_PROJECT_ID: z.string().default(''),
  GATE_ENVIRONMENT_ID: z.string().default(''),
  GATE_API_KEY: z.string().default(''),
  GATE_RESOURCE: z.string().url().default('https://clippingkk.annatarhe.com'),
  APP_ORIGIN: z.string().url().default('http://localhost:3101'),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3101'),
  ROOT_USERS: z.string().default('1'),
  DEBUG: z.enum(['true', 'false']).default('false'),
  GIT_COMMIT: z.string().default(''),

  WECHAT_APP_ID: z.string().optional(),
  WECHAT_SECRET: z.string().optional(),
  X_BASIC_AES_KEY: z.string().default('27fa3e2b4bb2a'),
  X_BASIC_AES_IV: z.string().default('091DD8C6AE176803467822616FC7F35E'),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  CF_TURNSTILE_SECRET: z.string().optional(),
  LEAN_CLOUD_HOST: z
    .string()
    .url()
    .default('https://clippingkk-lc.annatarhe.cn'),
  LEAN_CLOUD_APP_ID: z.string().optional(),
  LEAN_CLOUD_APP_KEY: z.string().optional(),
  APPLE_AUTH_REDIRECT_URI: optionalUrl,
  APPLE_AUTH_TEAM_ID: z.string().optional(),
  APPLE_AUTH_KEY_ID: z.string().optional(),
  APPLE_AUTH_SERVICE_ID: z.string().optional(),
  APPLE_AUTH_APP_PKG: z.string().optional(),
  APPLE_AUTH_PRIVATE_KEY_BASE64: z.string().optional(),

  // App Store subscriptions sold by the iOS app (see docs/billing.md).
  APPLE_IAP_BUNDLE_ID: z
    .string()
    .min(1)
    .default('com.annatarhe.clippingkk.clippingkk-ios'),
  // The app's numeric Apple ID; required to verify production purchases.
  APPLE_IAP_APP_APPLE_ID: z.string().regex(/^\d*$/).default('1537830952'),
  APPLE_IAP_PRODUCT_IDS: z
    .string()
    .default(
      'com.annatarhe.clippingkk.premium.monthly,com.annatarhe.clippingkk.premium.yearly'
    ),
  // App Review and TestFlight buy in the sandbox against production servers.
  APPLE_IAP_ALLOW_SANDBOX: z.enum(['0', '1']).default('1'),
  // Xcode StoreKit testing is unsigned; never honoured in production.
  APPLE_IAP_ALLOW_XCODE: z.enum(['0', '1']).default('0'),
  WENQU_ENDPOINT: z.string().url().default('https://wenqu.annatarhe.cn/api/v1'),
  WENQU_TOKEN: z.string().optional(),
  // AI chat, the reading features and credits (docs/ai.md, docs/ai-chat.md).
  // Auto, the chat picker's only choice, and the reading features run on
  // AI_CHAT_MODEL; titles come from the cheaper AI_TITLE_MODEL.
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_CHAT_MODEL: z.string().min(1).default('claude-sonnet-5-5'),
  AI_TITLE_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  AI_CREDITS_FREE: z.coerce.number().int().min(0).default(30),
  AI_CREDITS_PREMIUM: z.coerce.number().int().min(0).default(500),
  // `whsec_…` of the Gate webhook endpoint that forwards paid Stripe invoices.
  GATE_WEBHOOK_SECRET: z.string().optional(),
  MORALIS_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  // Signing secret of the Resend `email.received` webhook (see docs/email-import.md).
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  // The address readers send Kindle notebook exports to; shown in Settings.
  INBOUND_EMAIL_ADDRESS: z.email().optional().or(z.literal('')),
  // 1 accepts inbound mail Resend reports no DMARC result for. Off by default:
  // a forged From could otherwise import into a reader's library.
  EMAIL_IMPORT_ALLOW_MISSING_DMARC: z.enum(['0', '1']).default('0'),
  // For mail Resend gives no `authentication` verdict: the authserv-id it
  // stamps on Authentication-Results. Only a header pass from this server is
  // trusted. Leave it empty with Forge, which stamps no header.
  EMAIL_IMPORT_AUTHSERV_ID: z.string().optional(),
  S3_ENDPOINT: z.string().url().default('https://s3.bitiful.net'),
  S3_REGION: z.string().default('cn-east-1'),
  S3_BUCKET: z.string().optional(),
  S3_HOST: optionalUrl,
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  SENTRY_DSN: optionalUrl,
  OTEL_EXPORTER_OTLP_ENDPOINT: optionalUrl,
})

export type ServerEnv = z.infer<typeof envSchema> & {
  corsAllowedOrigins: Set<string>
  rootUsers: Set<number>
  debug: boolean
}

let parsedEnv: ServerEnv | undefined

export function getServerEnv(): ServerEnv {
  if (parsedEnv) return parsedEnv

  const values = envSchema.parse(process.env)
  if (values.LEGACY_AUTH_ENABLED === '1' && values.JWT_SECRET.length < 8)
    throw new Error(
      'JWT_SECRET of at least 8 characters is required while legacy authentication is enabled'
    )
  parsedEnv = {
    ...values,
    corsAllowedOrigins: new Set(
      values.CORS_ALLOWED_ORIGINS.split(',').map((value) => value.trim())
    ),
    rootUsers: new Set(
      values.ROOT_USERS.split(',')
        .map((value) => Number.parseInt(value.trim(), 10))
        .filter(Number.isFinite)
    ),
    debug: values.DEBUG === 'true',
  }
  return parsedEnv
}

export function requireEnv<K extends keyof ServerEnv>(
  key: K
): NonNullable<ServerEnv[K]> {
  const value = getServerEnv()[key]
  if (value === undefined || value === '') {
    throw new Error(`${String(key)} is required for this integration`)
  }
  return value as NonNullable<ServerEnv[K]>
}

export function resetServerEnvForTests() {
  parsedEnv = undefined
}
