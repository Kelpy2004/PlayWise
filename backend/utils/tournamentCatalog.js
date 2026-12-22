const seedTournaments = require('../data/seedTournaments')
const { getPrisma, isDatabaseReady } = require('../lib/prisma')
const { logger } = require('../lib/logger')
const { loadGameImages } = require('./gameCatalog')
const { needsSave } = require('./needsSave')
const { loadProviderTournaments } = require('./tournamentProvider')
const { loadFaceitTournaments } = require('./faceitProvider')
const { loadPandaScoreTournaments } = require('./pandaScoreProvider')
const { OPEN_ENDED_MS, inferTournamentStatus, runsTooLong } = require('./tournamentStatus')

const PROVIDER_CACHE_MS = 2 * 60 * 1000
const providerCache = new Map()

function normalizeQuery(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function formatTournamentRow(row, now) {
  return {
    ...row,
    status: inferTournamentStatus(row, now),
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  }
}

function mergeTournaments(...lists) {
  const bySlug = new Map()
  for (const entry of lists.flat()) {
    if (entry.slug && !bySlug.has(entry.slug)) bySlug.set(entry.slug, entry)
  }
  return [...bySlug.values()]
}

async function syncProviderTournaments(prisma, providerTournaments) {
  // if this read fails, every tournament gets saved
  const savedRows = await prisma.tournament
    .findMany({ where: { slug: { in: providerTournaments.map((entry) => entry.slug) } } })
    .catch(() => [])
  const savedBySlug = new Map(savedRows.map((row) => [row.slug, row]))

  const results = await Promise.allSettled(
    providerTournaments.map(async (entry) => {
      const fields = {
        title: entry.title,
        gameSlug: entry.gameSlug || null,
        status: entry.status,
        startsAt: new Date(entry.startsAt),
        endsAt: entry.endsAt ? new Date(entry.endsAt) : null,
        metadata: entry.metadata || undefined
      }
      if (!needsSave(savedBySlug.get(entry.slug), fields)) return

      await prisma.tournament.upsert({
        where: { slug: entry.slug },
        update: fields,
        create: { slug: entry.slug, ...fields }
      })
    })
  )

  const failed = results.filter((result) => result.status === 'rejected')
  if (failed.length) {
    logger.warn({ error: failed[0].reason, count: failed.length }, 'Some tournaments could not be saved')
  }
}

async function fetchProviderTournaments(gameQuery) {
  // each loader logs its own failure and returns an empty list
  const batches = await Promise.all([
    loadProviderTournaments({ gameQuery }),
    loadFaceitTournaments({ gameQuery }),
    loadPandaScoreTournaments({ gameQuery })
  ])
  const tournaments = mergeTournaments(...batches).filter((entry) => entry.startsAt && entry.status !== 'ENDED' && !runsTooLong(entry))

  if (isDatabaseReady()) await syncProviderTournaments(getPrisma(), tournaments)
  return tournaments
}

// one page view asks for tournaments several times, and start.gg limits calls per minute
function getProviderTournaments(gameQuery) {
  const now = Date.now()
  for (const [key, entry] of providerCache) {
    if (entry.expiresAt <= now) providerCache.delete(key)
  }

  const key = gameQuery.toLowerCase()
  if (!providerCache.has(key)) {
    providerCache.set(key, { result: fetchProviderTournaments(gameQuery), expiresAt: now + PROVIDER_CACHE_MS })
  }
  return providerCache.get(key).result
}

function loadWithoutDatabase(providerTournaments, normalizedQuery, limit) {
  const seeds = seedTournaments
    .map((entry) => ({ ...entry, status: inferTournamentStatus(entry) }))
    .filter((entry) => entry.status !== 'ENDED')
    .filter((entry) =>
      normalizeQuery(entry.title).includes(normalizedQuery) || normalizeQuery(entry.gameSlug).includes(normalizedQuery)
    )

  return mergeTournaments(providerTournaments, seeds)
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
    .slice(0, limit)
}

async function addGameImages(tournaments) {
  const slugs = tournaments.map((entry) => entry.gameSlug).filter(Boolean)
  // the events matter more than their covers
  const images = await loadGameImages(slugs).catch(() => new Map())
  return tournaments.map((entry) => ({ ...entry, gameImage: images.get(entry.gameSlug) || null }))
}

async function loadTournaments(options = {}) {
  return addGameImages(await findTournaments(options))
}

async function findTournaments(options) {
  const queryText = String(options.gameQuery || '').trim()
  const normalizedQuery = normalizeQuery(queryText)
  const limit = Math.min(300, Number(options.limit) || 80)
  const providerTournaments = await getProviderTournaments(queryText)

  if (!isDatabaseReady()) return loadWithoutDatabase(providerTournaments, normalizedQuery, limit)

  const now = new Date()
  const notOver = {
    OR: [{ endsAt: { gt: now } }, { endsAt: null, startsAt: { gt: new Date(now.getTime() - OPEN_ENDED_MS) } }]
  }
  const matchesQuery = {
    OR: [
      { title: { contains: queryText, mode: 'insensitive' } },
      { gameSlug: { contains: normalizedQuery, mode: 'insensitive' } },
      { slug: { in: providerTournaments.map((entry) => entry.slug) } }
    ]
  }

  try {
    const conditions = normalizedQuery ? [notOver, matchesQuery] : [notOver]
    const { tournament } = getPrisma()
    // newest start first for live ones, or leagues that run all year would bury tonight's matches
    const [live, upcoming] = await Promise.all([
      tournament.findMany({
        where: { AND: [...conditions, { startsAt: { lte: now } }] },
        orderBy: { startsAt: 'desc' },
        take: limit
      }),
      tournament.findMany({
        where: { AND: [...conditions, { startsAt: { gt: now } }] },
        orderBy: { startsAt: 'asc' },
        take: limit
      })
    ])
    return [...live, ...upcoming]
      .filter((row) => !runsTooLong(row))
      .slice(0, limit)
      .map((row) => formatTournamentRow(row, now))
  } catch (error) {
    logger.warn({ error }, 'Tournament DB query failed, falling back to providers + seed data')
    return loadWithoutDatabase(providerTournaments, normalizedQuery, limit)
  }
}

async function ensureTournamentsSeeded() {
  if (!isDatabaseReady()) return

  const prisma = getPrisma()
  const count = await prisma.tournament.count()
  if (count > 0) return

  await prisma.tournament.createMany({
    data: seedTournaments.map((entry) => ({
      slug: entry.slug,
      title: entry.title,
      gameSlug: entry.gameSlug || null,
      status: inferTournamentStatus(entry),
      startsAt: new Date(entry.startsAt),
      endsAt: entry.endsAt ? new Date(entry.endsAt) : null,
      metadata: entry.metadata || null
    })),
    skipDuplicates: true
  })
}

module.exports = {
  ensureTournamentsSeeded,
  loadTournaments,
  syncProviderTournaments
}
