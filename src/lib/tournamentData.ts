// View models for the Tournaments page, built from the backend's tournament records.

import type { TournamentRecord } from '../types/api'

const HOUR = 3600000

export interface SourceDef {
  name: string
  color: string
  text: string
}

export const SRC = {
  startgg: { name: 'start.gg', color: 'var(--vio-bg)', text: '#fff' },
  faceit: { name: 'FACEIT', color: '#ff9410', text: '#0b0a12' },
  pandascore: { name: 'PandaScore', color: '#1fd7ff', text: '#0b0a12' },
  // events added by an admin have no provider
  playwise: { name: 'PlayWise', color: '#caff3f', text: '#0b0a12' },
} satisfies Record<string, SourceDef>

export type SourceKey = keyof typeof SRC
export const SOURCE_KEYS = Object.keys(SRC) as SourceKey[]

export const FILTER_DEFS: Array<{ id: 'date' | 'region'; label: string; options: Array<[string, string]> }> = [
  { id: 'date', label: 'Window', options: [['all', 'Any date'], ['48h', 'Next 48h'], ['week', 'This week'], ['month', 'This month']] },
  { id: 'region', label: 'Region', options: [['all', 'Any region'], ['India', 'India'], ['Asia', 'Asia'], ['EU', 'EU'], ['NA', 'NA'], ['Other', 'Other / online']] },
]

export interface TItem {
  id: string
  gameSlug: string
  gameImage: string | null
  game: string
  accent: string
  title: string
  src: SourceKey
  live: boolean
  canRegister: boolean
  deadlineAt: number // registration close while entries are open, otherwise the start
  startLabel: string
  region: string
  venue: string
  url: string | null
}

export function fmtLeft(ms: number): string {
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`
  return `${sec}s`
}

const ASIA_CODES = new Set(['JP', 'KR', 'CN', 'SG', 'TH', 'PH', 'MY', 'ID', 'VN', 'TW', 'HK', 'MO', 'BD', 'PK', 'LK', 'NP', 'ASIA'])
const EU_CODES = new Set(['GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'SE', 'NO', 'DK', 'FI', 'PL', 'PT', 'AT', 'CH', 'CZ', 'IE', 'GR', 'HU', 'RO', 'UA', 'EU', 'WEU', 'EEU'])
const NA_CODES = new Set(['US', 'CA', 'MX', 'NA'])

function regionFromCode(code: string): string {
  const c = code.toUpperCase()
  if (c === 'IN') return 'India'
  if (ASIA_CODES.has(c)) return 'Asia'
  if (EU_CODES.has(c)) return 'EU'
  if (NA_CODES.has(c)) return 'NA'
  return 'Other'
}

const RAIL_ACCENTS = ['#ff2e6e', '#ffb627', '#1fd7ff', '#a24dff', '#caff3f']
export function accentFor(slug: string): string {
  let h = 0
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0
  return RAIL_ACCENTS[h % RAIL_ACCENTS.length]
}

export function titleFromSlug(slug: string): string {
  return slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

export function abbrOf(name: string): string {
  return name.split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || name.slice(0, 3).toUpperCase()
}

export function toItems(tournaments: TournamentRecord[], now = Date.now()): TItem[] {
  return tournaments.map((t) => {
    const meta = (t.metadata || {}) as Record<string, unknown>
    const text = (key: string) => (typeof meta[key] === 'string' ? (meta[key] as string) : '')
    const gameSlug = t.gameSlug || 'other'
    const live = t.status === 'LIVE_NOW'
    const regCloses = Date.parse(text('registrationClosesAt'))
    const canRegister = !live && regCloses > now
    const country = text('countryCode') || text('country')
    return {
      id: t.slug,
      gameSlug,
      gameImage: t.gameImage || null,
      game: text('videogame') || titleFromSlug(gameSlug),
      accent: accentFor(gameSlug),
      title: t.title,
      src: SOURCE_KEYS.find((key) => key === meta.provider) || 'playwise',
      live,
      canRegister,
      deadlineAt: canRegister ? regCloses : Date.parse(t.startsAt),
      startLabel: new Date(t.startsAt).toLocaleString('en-US', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
      region: regionFromCode(country || text('region')),
      venue: [text('city'), country].filter(Boolean).join(', '),
      url: text('registrationUrl') || text('url') || null,
    }
  })
}

export function isClosingSoon(t: TItem, now: number): boolean {
  return t.canRegister && t.deadlineAt > now && t.deadlineAt - now < 48 * HOUR
}

export function statusBadge(t: TItem, now: number): { label: string; hot: boolean } {
  if (t.live) return { label: 'LIVE', hot: true }
  if (isClosingSoon(t, now)) return { label: 'CLOSING SOON', hot: true }
  return { label: t.canRegister ? 'OPEN' : 'UPCOMING', hot: false }
}

export function countdown(t: TItem, now: number): { label: string; value: string } {
  if (t.live) return { label: 'Status', value: 'Live now' }
  const ms = t.deadlineAt - now
  if (t.canRegister) return { label: 'Registration closes in', value: ms > 0 ? fmtLeft(ms) : 'Closed' }
  return { label: 'Starts in', value: ms > 0 ? fmtLeft(ms) : 'Started' }
}
