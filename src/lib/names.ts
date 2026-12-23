import type { Settings } from './types'
/** Known spelling differences between the platform list and the feedback list. Used only to link names, never to change records. */
const known: Record<string, string> = { henkleadhesive: 'henkaladhesive', pringle: 'pringles', revloncosmatic: 'revloncosmetic', cosmi: 'cosmic' }
export const baseKey = (s: string) => {
  const k = s.toLowerCase().replace(/[’`]/g, "'").replace(/^tiktok\s+/, '').replace(/^l'or[eé]al\s+/, '').replace(/\s+store$/, '').replace(/[^a-z0-9]/g, '')
  return known[k] ?? k
}
export const storeKey = (s: string, set: Settings) => { const k = baseKey(s); return set.aliases[k] ?? k }
export const labelKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
export const isQuality = (r: string) => labelKey(r) === 'quality issue'
