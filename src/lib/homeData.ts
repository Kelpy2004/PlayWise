// Data helpers for the PlayWise homepage (ported from the design prototype's view
// logic). Maps real API records to the view-model the design markup expects.

import type { DealRecord, NewsItem, TournamentRecord } from '../types/api'
import type { GameRecord } from '../types/catalog'

// slug → cover image map, used to give tournaments (and image-less deals) real art.
export type CoverMap = Record<string, string>

export function buildCoverMap(games: Array<Pick<GameRecord, 'slug' | 'image'>>): CoverMap {
  const map: CoverMap = {}
  for (const g of games) {
    if (g.slug && g.image) map[g.slug] = g.image
  }
  return map
}

// Cover gradients cycled across cards (from the design's buildVM()).
export const GRADS = [
  'linear-gradient(135deg,#a24dff,#ff2e6e)',
  'linear-gradient(135deg,#1fd7ff,#a24dff)',
  'linear-gradient(135deg,#ff2e6e,#ffb627)',
  'linear-gradient(135deg,#caff3f,#1fd7ff)',
  'linear-gradient(135deg,#ffb627,#ff2e6e)',
  'linear-gradient(135deg,#a24dff,#1fd7ff)',
  'linear-gradient(135deg,#1fd7ff,#caff3f)',
  'linear-gradient(135deg,#ff2e6e,#a24dff)',
]

const STORE_COLORS: Record<string, string> = {
  Steam: '#1fd7ff',
  Epic: '#e9e6f5',
  'Epic Games': '#e9e6f5',
  Xbox: '#caff3f',
  'GeForce NOW': '#caff3f',
  NVIDIA: '#caff3f',
  Ubisoft: '#1fd7ff',
  EA: '#ff2e6e',
  GOG: '#a24dff',
}

export function storeColor(store?: string | null): string {
  if (!store) return '#a24dff'
  return STORE_COLORS[store] || '#a24dff'
}

function coverFor(index: number, offset = 0): string {
  return GRADS[(index + offset) % GRADS.length]
}

function humanize(slug?: string | null): string {
  if (!slug) return ''
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function fmtMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: amount >= 100 ? 0 : 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(2)}`
  }
}

// ---- relative-time helpers -------------------------------------------------
export function relPast(iso: string, now = Date.now()): string {
  const s = (now - new Date(iso).getTime()) / 1000
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

export function relFuture(iso: string, now = Date.now()): string {
  const s = (new Date(iso).getTime() - now) / 1000
  if (s <= 0) return 'now'
  if (s < 3600) return `in ${Math.round(s / 60)}m`
  if (s < 86400) return `in ${Math.round(s / 3600)}h`
  const d = Math.floor(s / 86400)
  const h = Math.round((s % 86400) / 3600)
  return `in ${d}d${h ? ` ${h}h` : ''}`
}

export function fmtDM(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

// ---- view-models -----------------------------------------------------------
export interface DealVM {
  title: string
  cover: string
  image?: string | null
  store: string
  storeColor: string
  badge: string
  badgeColor: string
  priceText: string
  origText: string
  url?: string
  gameSlug?: string | null
}

export interface TournVM {
  title: string
  game: string
  gameSlug?: string | null
  cover: string
  image?: string | null
  live: boolean
  when: string
  rel: string
  statusColor: string
  statusLabel: string
  startsAt: string
  url?: string | null
}

export interface NewsVM {
  title: string
  source: string
  cover: string
  image?: string | null
  srcColor: string
  time: string
  publishedAt: string
  url?: string
  rank?: string
}

export function mapDeals(deals: DealRecord[], covers: CoverMap = {}): DealVM[] {
  return deals.map((d, i) => {
    const isFree = d.type === 'FREE_GAME' || d.dealPrice === 0
    const deal = typeof d.dealPrice === 'number' ? d.dealPrice : 0
    const orig = typeof d.originalPrice === 'number' ? d.originalPrice : 0
    return {
      title: d.title,
      cover: coverFor(i),
      image: d.imageUrl || (d.gameSlug ? covers[d.gameSlug] : null) || null,
      store: d.store,
      storeColor: storeColor(d.store),
      badge: isFree ? 'FREE' : `−${d.discountPct ?? 0}%`,
      badgeColor: isFree ? '#1fd7ff' : '#caff3f',
      priceText: isFree ? 'Free' : fmtMoney(deal, d.currency),
      origText: orig ? fmtMoney(orig, d.currency) : '',
      url: d.url,
      gameSlug: d.gameSlug,
    }
  })
}

export function mapTourns(tourns: TournamentRecord[], now = Date.now(), covers: CoverMap = {}): TournVM[] {
  return tourns.map((t, i) => {
    const live = t.status === 'LIVE_NOW'
    const meta = t.metadata || {}
    const gameName =
      (typeof meta.videogame === 'string' && meta.videogame) ||
      humanize(t.gameSlug) ||
      t.title.split(/[—:-]/)[0].trim()
    return {
      title: t.title,
      game: gameName,
      gameSlug: t.gameSlug,
      cover: coverFor(i, 2),
      image: (t.gameSlug ? covers[t.gameSlug] : null) || null,
      live,
      when: live ? 'LIVE NOW' : fmtDM(t.startsAt),
      rel: live ? 'On air now' : relFuture(t.startsAt, now),
      statusColor: live ? '#ff2e6e' : 'rgba(0,0,0,.55)',
      statusLabel: live ? 'LIVE' : 'UPCOMING',
      startsAt: t.startsAt,
      url: (typeof meta.url === 'string' && meta.url) || (typeof meta.registrationUrl === 'string' && meta.registrationUrl) || null,
    }
  })
}

// ---- Live ticker (the moving discount/free/live strip in the shell header) --
export interface TickerItem {
  label: string
  color: string
  text: string
}

function shortStore(store?: string | null): string {
  if (!store) return ''
  return store.replace(/ (Games )?Store$/i, '').split(' ')[0]
}

// Build the marquee from real data: live tournaments, free games, biggest
// discounts and the latest headlines — interleaved so the strip feels varied.
export function buildTicker(deals: DealRecord[], tourns: TournamentRecord[], news: NewsItem[]): TickerItem[] {
  const live: TickerItem[] = tourns
    .filter((t) => t.status === 'LIVE_NOW')
    .slice(0, 3)
    .map((t) => {
      const vg = typeof t.metadata?.videogame === 'string' ? t.metadata.videogame : ''
      // start.gg buckets misc games under "Other" — skip those and use the event title.
      const name = [vg, humanize(t.gameSlug)].find((x) => x && x.toLowerCase() !== 'other') || t.title
      return { label: 'LIVE', color: 'var(--pink)', text: name }
    })

  const free: TickerItem[] = deals
    .filter((d) => d.type === 'FREE_GAME' || d.dealPrice === 0)
    .slice(0, 5)
    .map((d) => ({ label: 'FREE', color: 'var(--cyan-tx)', text: `${d.title} · ${shortStore(d.store)}` }))

  const discount: TickerItem[] = deals
    .filter((d) => d.type !== 'FREE_GAME' && (d.discountPct ?? 0) > 0)
    .sort((a, b) => (b.discountPct ?? 0) - (a.discountPct ?? 0))
    .slice(0, 8)
    .map((d) => ({
      label: `−${d.discountPct}%`,
      color: (d.discountPct ?? 0) >= 50 ? 'var(--lime-tx)' : 'var(--amber-tx)',
      text: `${d.title} · ${shortStore(d.store)}`,
    }))

  const fresh: TickerItem[] = news
    .slice(0, 3)
    .map((n) => ({ label: 'NEW', color: 'var(--amber-tx)', text: n.title.length > 46 ? `${n.title.slice(0, 46)}…` : n.title }))

  // round-robin interleave the buckets so categories alternate
  const buckets = [live, free, discount, fresh]
  const out: TickerItem[] = []
  for (let i = 0; out.length < 16; i++) {
    let added = false
    for (const b of buckets) {
      if (b[i]) { out.push(b[i]); added = true }
    }
    if (!added) break
  }
  return out
}

export function mapNews(news: NewsItem[], now = Date.now()): NewsVM[] {
  return news.map((n, i) => ({
    title: n.title,
    source: n.source,
    cover: coverFor(i, 4),
    image: n.image || null,
    srcColor: storeColor(n.source),
    time: relPast(n.publishedAt, now),
    publishedAt: n.publishedAt,
    url: n.url,
  }))
}

// Seeded sample of n items — fresh per visit but stable within it.
export function seededPick<T>(arr: T[], seed: number, n: number): T[] {
  const a = [...arr]
  let s = seed || 1
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}
