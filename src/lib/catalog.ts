import gameLibrary from '../data/gameLibrary.json'
import type { GameRecord } from '../types/catalog'

let featuredCache: GameRecord[] | null = null
let openSourceCache: GameRecord[] | null = null

function ensureGenres(game: Partial<GameRecord>): string[] {
  if (Array.isArray(game.genre)) return game.genre
  if (Array.isArray(game.genres)) return game.genres
  if (typeof game.genre === 'string' && game.genre) return [game.genre]
  return []
}

function normalizeGame(game: Partial<GameRecord>): GameRecord {
  const genres = ensureGenres(game)
  const ratings = game.structuredRatings
  const averageRating = ratings
    ? Object.values(ratings).reduce((total, value) => total + Number(value || 0), 0) / Object.keys(ratings).length
    : null

  return {
    ...game,
    slug: game.slug || '',
    title: game.title || 'Unknown title',
    genre: genres,
    genres,
    averageRating,
    openSource: Boolean(game.downloadUrl || game.licenseTag)
  } as GameRecord
}

export function getFeaturedGames(): GameRecord[] {
  if (!featuredCache) {
    featuredCache = (gameLibrary.featured as Partial<GameRecord>[]).map(normalizeGame)
  }

  return featuredCache
}

export function getOpenSourceGames(): GameRecord[] {
  if (!openSourceCache) {
    openSourceCache = (gameLibrary.openSource as Partial<GameRecord>[]).map(normalizeGame)
  }

  return openSourceCache
}

export function getAllGames(): GameRecord[] {
  return [...getFeaturedGames(), ...getOpenSourceGames()]
}

export function getGameBySlug(slug?: string): GameRecord | null {
  if (!slug) return null
  return getAllGames().find((game) => game.slug === slug) || null
}

export function getRelatedGames(game: GameRecord): GameRecord[] {
  const bySlug = (game.similarGames || [])
    .map((slug) => getGameBySlug(slug))
    .filter((entry): entry is GameRecord => Boolean(entry))

  if (bySlug.length) {
    return bySlug
  }

  return getAllGames()
    .filter((entry) => entry.slug !== game.slug)
    .filter((entry) => entry.genre.some((genre) => game.genre.includes(genre)))
    .slice(0, 3)
}
