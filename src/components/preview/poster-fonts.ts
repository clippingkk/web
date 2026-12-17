// Kana, CJK unified ideographs (incl. extension A) and compatibility ideographs.
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/

// Literata comes from the root layout (src/app/fonts.ts: every upright weight
// and 400 italic); share-preview.tsx imports WenKai 400/700.
export const LATIN_STACK = '"Literata", "LXGW WenKai", serif'
export const CJK_STACK = '"LXGW WenKai", "Literata", serif'

export function isLatin(text: string) {
  return !CJK.test(text)
}

// Literata's latin subset also claims U+2000-206F, so leading with it would
// set Chinese quotes, ellipses and dashes as narrow Latin punctuation.
export function posterFontFamily(text: string) {
  return isLatin(text) ? LATIN_STACK : CJK_STACK
}
