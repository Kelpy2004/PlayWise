// Data layer for the All Games page (Constellation + Chart + Stacks fusion).
// Normalizes whatever api.fetchLibrary returns into a uniform shape and provides
// grouping/positioning helpers.

export interface LibGame {
  slug: string
  title: string
  year: number | null
  genres: string[]
  stores: string[]
  platforms: string[]
  averageRating: number | null
  popularityScore: number | null
  image: string | null
  banner: string | null
  releaseTimestamp: string | null
  publisher: string | null
}

export interface Game {
  slug: string
  title: string
  score: number // 0–10
  pop: number // 0–100 percentile
  genres: string[]
  platforms: string[]
  year: number
  image: string | null
  cover: string // gradient fallback
  genre: string // primary genre (for colour)
}

export const GRADS = [
  'linear-gradient(135deg,#a24dff,#ff2e6e)', 'linear-gradient(135deg,#1fd7ff,#a24dff)', 'linear-gradient(135deg,#ff2e6e,#ffb627)',
  'linear-gradient(135deg,#caff3f,#1fd7ff)', 'linear-gradient(135deg,#ffb627,#ff2e6e)', 'linear-gradient(135deg,#a24dff,#1fd7ff)',
  'linear-gradient(135deg,#1fd7ff,#caff3f)', 'linear-gradient(135deg,#ff2e6e,#a24dff)',
]

export const GENRE_COLOR: Record<string, string> = {
  RPG: '#a24dff', Action: '#ff2e6e', Shooter: '#1fd7ff', Roguelike: '#caff3f', Simulation: '#ffb627', Sim: '#ffb627',
  Racing: '#1fd7ff', Horror: '#ff2e6e', Metroidvania: '#caff3f', Adventure: '#ffb627', Strategy: '#a24dff', Indie: '#caff3f',
  Puzzle: '#1fd7ff', Sports: '#ffb627', Platformer: '#caff3f', 'Co-op': '#1fd7ff', Sandbox: '#a24dff', Survival: '#ff2e6e',
}
export function genreColor(genre?: string): string {
  if (!genre) return '#a24dff'
  return GENRE_COLOR[genre] || '#a24dff'
}

export const PLAT_COLOR: Record<string, string> = { PC: '#1fd7ff', Xbox: '#caff3f', PlayStation: '#a24dff', PS: '#a24dff', Switch: '#ff2e6e', 'GeForce NOW': '#caff3f' }
export const PLATFORMS = ['PC', 'Steam', 'Epic', 'Xbox', 'PlayStation', 'Switch', 'GeForce NOW']

export function matchesPlatform(g: Game, plat: string, raw?: LibGame): boolean {
  const hay = [...g.platforms, ...(raw?.stores || [])].map((s) => s.toLowerCase())
  const p = plat.toLowerCase()
  if (p === 'pc') return hay.some((h) => h.includes('pc') || h.includes('windows') || h.includes('steam') || h.includes('epic'))
  if (p === 'playstation') return hay.some((h) => h.includes('playstation') || h.includes('ps'))
  return hay.some((h) => h.includes(p))
}

export type Sort = 'rated' | 'popular' | 'az' | 'new'

export function normalize(raw: LibGame[]): Game[] {
  if (!raw.length) return []
  const maxR = Math.max(...raw.map((g) => g.averageRating || 0))
  const scale = maxR <= 5 ? 2 : maxR <= 10 ? 1 : maxR <= 100 ? 0.1 : 1
  // popularity percentile
  const popVals = raw.map((g) => g.popularityScore || 0)
  const sortedPop = [...popVals].sort((a, b) => a - b)
  const pct = (v: number) => {
    if (sortedPop.length < 2) return 50
    const idx = sortedPop.findIndex((x) => x >= v)
    return Math.round(((idx < 0 ? sortedPop.length - 1 : idx) / (sortedPop.length - 1)) * 100)
  }
  return raw.map((g, i) => ({
    slug: g.slug,
    title: g.title,
    score: Math.max(0, Math.min(10, (g.averageRating || 0) * scale)),
    pop: pct(g.popularityScore || 0),
    genres: g.genres?.length ? g.genres : ['Game'],
    platforms: g.platforms?.length ? g.platforms : g.stores || [],
    year: g.year || (g.releaseTimestamp ? new Date(g.releaseTimestamp).getFullYear() : 0),
    image: g.image || g.banner || null,
    cover: GRADS[i % GRADS.length],
    genre: (g.genres && g.genres[0]) || 'Game',
  }))
}

export function sortGames(games: Game[], sort: Sort): Game[] {
  const arr = [...games]
  if (sort === 'rated') arr.sort((a, b) => b.score - a.score || b.pop - a.pop)
  else if (sort === 'popular') arr.sort((a, b) => b.pop - a.pop || b.score - a.score)
  else if (sort === 'az') arr.sort((a, b) => a.title.localeCompare(b.title))
  else arr.sort((a, b) => b.year - a.year || b.score - a.score)
  return arr
}

// Seeded shuffle so the map can show a fresh, class-correct sample each visit.
export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr]
  let s = seed || 1
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export type ChartWindow = 'all' | 'recent'
export const CHART_WINDOWS: Array<[ChartWindow, string]> = [['all', 'All-time'], ['recent', 'New & recent']]

export function chartRank(games: Game[], w: ChartWindow): Game[] {
  const thisYear = new Date().getFullYear()
  const inWindow = w === 'all' ? games : games.filter((g) => g.year === thisYear || g.year === thisYear - 1)
  return sortGames(inWindow, 'popular')
}

// Joins two result lists, the first one wins when both have the same game.
export function mergeGames(a: LibGame[], b: LibGame[]): LibGame[] {
  const seen = new Set(a.map((g) => g.slug))
  return [...a, ...b.filter((g) => !seen.has(g.slug))]
}

export interface CategorySection { category: string; accent: string; stamp: string; games: Game[] }

// Gamer-vocabulary buckets. Curated keyword sets supply the signals the catalog
// data doesn't carry (open-world / co-op / competitive / hub-based); unknown
// titles fall back to genre + popularity heuristics.
const COMPETITIVE = ['valorant', 'counter-strike', 'apex-legends', 'overwatch', 'rocket-league', 'fortnite', 'dota', 'league-of-legends', 'rainbow-six', 'street-fighter', 'tekken', 'brawlhalla', 'destiny-2', 'call-of-duty', 'halo-infinite', 'the-finals', 'marvel-rivals']
const COOP = ['it-takes-two', 'helldivers', 'sea-of-thieves', 'lethal-company', 'deep-rock', 'valheim', 'phasmophobia', 'left-4-dead', 'back-4-blood', 'grounded', 'raft', 'gtfo', 'remnant', 'payday']
const OPEN_WORLD = ['elden-ring', 'witcher-3', 'red-dead', 'cyberpunk-2077', 'grand-theft-auto', 'skyrim', 'fallout', 'horizon', 'starfield', 'assassins-creed', 'ghost-of-tsushima', 'far-cry', 'forza-horizon', 'no-mans-sky', 'subnautica', 'dragons-dogma', 'hogwarts', 'watch-dogs', 'dying-light', 'the-crew', 'genshin', 'palworld', 'avatar-frontiers']
const SEMI_OPEN = ['god-of-war', 'control', 'alan-wake', 'spider-man', 'returnal', 'jedi', 'death-stranding', 'sekiro', 'baldurs-gate', 'mass-effect', 'final-fantasy', 'resident-evil', 'metro', 'uncharted', 'last-of-us', 'hellblade', 'prince-of-persia', 'star-wars-outlaws', 'lies-of-p', 'plague-tale']
const SIM_GENRES = ['Simulation', 'Sim', 'Strategy', 'Sandbox']

const anyHit = (slug: string, list: string[]) => list.some((k) => slug.includes(k))

export function categorize(g: Game): string {
  const s = g.slug
  const inSim = SIM_GENRES.includes(g.genre) || g.genres.some((x) => SIM_GENRES.includes(x))
  if (anyHit(s, COMPETITIVE)) return 'Competitive'
  if (anyHit(s, COOP)) return 'Co-op'
  if (anyHit(s, OPEN_WORLD)) return 'Open world'
  if (anyHit(s, SEMI_OPEN)) return 'Semi-open'
  if (inSim) return 'Simulation & strategy'
  if (g.pop >= 72) return 'AAA'
  return 'AA & Indie'
}

// Display order + accent + short gamer-style stamp.
export const CATEGORY_META: Array<[string, string, string]> = [
  ['AAA', 'var(--pink)', 'AAA'],
  ['Open world', 'var(--cyan)', 'OW'],
  ['Semi-open', 'var(--vio)', 'SEMI'],
  ['Competitive', 'var(--lime)', 'PVP'],
  ['Co-op', 'var(--amber)', 'CO'],
  ['Simulation & strategy', 'var(--cyan)', 'SIM'],
  ['AA & Indie', 'var(--amber)', 'AA'],
]

// Group games into gamer-style categories (each game in exactly one), in the
// curated order, games within each ordered by the active sort.
export function buildCategories(games: Game[], sort: Sort): CategorySection[] {
  const map = new Map<string, Game[]>()
  games.forEach((g) => { const c = categorize(g); if (!map.has(c)) map.set(c, []); map.get(c)!.push(g) })
  return CATEGORY_META.filter(([c]) => map.has(c)).map(([category, accent, stamp]) => ({ category, accent, stamp, games: sortGames(map.get(category)!, sort) }))
}

// map positioning
export const mapX = (pop: number) => Math.max(5, Math.min(94, 5 + (pop / 100) * 89))
export const mapY = (score: number) => Math.max(6, Math.min(90, 90 - ((score - 5) / (10 - 5)) * 84))
