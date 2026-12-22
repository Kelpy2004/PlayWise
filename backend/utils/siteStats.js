const { getPrisma, isDatabaseReady } = require('../lib/prisma')
const { getDealsCache } = require('./dealsAggregator')
const { getCachedGameCount, loadGames } = require('./gameCatalog')
const { loadTournaments } = require('./tournamentCatalog')

const LOAD_TIMEOUT_MS = 5_000

const counts = { gameCount: 0, tournamentCount: 0 }

function withTimeout(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), LOAD_TIMEOUT_MS).unref())
  ])
}

// the in-memory catalog stops at the top 3000 games, so the full count comes from the database
async function countGames() {
  return isDatabaseReady() ? getPrisma().game.count() : (await loadGames()).length
}

// a slow or failed load keeps the last known count instead of dropping to zero
async function refreshSiteStats() {
  try {
    counts.gameCount = await withTimeout(countGames())
  } catch {
    counts.gameCount = Math.max(counts.gameCount, getCachedGameCount())
  }

  const tournaments = await withTimeout(loadTournaments()).catch(() => null)
  if (Array.isArray(tournaments)) counts.tournamentCount = tournaments.length
}

function getSiteStats() {
  const deals = getDealsCache().data || []
  const stores = [...new Set(deals.map((deal) => deal.store).filter(Boolean))]

  return {
    gameCount: counts.gameCount || getCachedGameCount(),
    dealCount: deals.length,
    freeCount: deals.filter((deal) => deal.type === 'FREE_GAME' || deal.dealPrice === 0).length,
    storeCount: stores.length,
    stores,
    tournamentCount: counts.tournamentCount
  }
}

module.exports = { getSiteStats, refreshSiteStats }
