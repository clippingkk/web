const BASE83 =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'

/**
 * A cover's average colour, read from its blurhash without decoding the
 * image: characters 2–5 are the DC component, an sRGB colour in base 83.
 */
export function blurhashColor(hash?: string | null): string | null {
  if (!hash || hash.length < 6) return null
  let value = 0
  for (const char of hash.slice(2, 6)) {
    const digit = BASE83.indexOf(char)
    if (digit < 0) return null
    value = value * 83 + digit
  }
  if (value > 0xffffff) return null
  return `rgb(${value >> 16} ${(value >> 8) & 255} ${value & 255})`
}
