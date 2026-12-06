export const COOKIE_TOKEN_KEY = 'ck-token'
export const USER_ID_KEY = 'ck-uid'
export const STORAGE_LANG_KEY = 'ck-lang'
export const STORAGE_THEME_KEY = 'ck-theme'
export type IUserToken = {
  profile: any
  token: string
  createdAt: number
}
/** The reader's IANA time zone, so the server counts their days as they do. */
export const STORAGE_TZ_KEY = 'ck-tz'
