require('dotenv').config()

const { createApp } = require('./app')
const { connectWithRetry } = require('./lib/connectWithRetry')
const { env } = require('./lib/env')
const { logger } = require('./lib/logger')
const { connectPrisma } = require('./lib/prisma')
const { initSentry } = require('./lib/sentry')
const { startDealsRefreshLoop } = require('./utils/dealsAggregator')
const { ensureGamesSeeded, syncExpandedCatalogToDatabase } = require('./utils/gameCatalog')
const { startNewsWarmup } = require('./utils/newsAggregator')
const { startNotificationJobs } = require('./utils/notificationScheduler')
const { syncNvidiaToDatabase } = require('./utils/nvidiaCatalog')
const { startPriceRefreshLoop } = require('./utils/priceTracker')
const { refreshSiteStats } = require('./utils/siteStats')
const { ensureTournamentsSeeded } = require('./utils/tournamentCatalog')

const STATS_REFRESH_INTERVAL_MS = 60_000
const FIRST_STATS_REFRESH_DELAY_MS = 10_000

// a local copy pointed at the production database must not run catalog writes,
// refresh loops or email jobs, or it would duplicate the deployed instance's work
const DEV_LIGHT = process.env.DEV_LIGHT_START === 'true'

async function connectDatabase() {
  if (!process.env.DATABASE_URL) {
    logger.info('DATABASE_URL not found, so running in demo mode.')
    return
  }

  await connectWithRetry(connectPrisma)

  try {
    await ensureGamesSeeded()
    if (!DEV_LIGHT) {
      await syncExpandedCatalogToDatabase(env.IGDB_TOP_GAMES_LIMIT)
      await syncNvidiaToDatabase()
    }
    await ensureTournamentsSeeded()
    logger.info('PostgreSQL connected successfully and seeds are ready.')
    void refreshSiteStats()
  } catch (error) {
    logger.error({ error }, 'Catalog seeding failed. Serving what is already in the database.')
  }
}

function startBackgroundJobs() {
  if (DEV_LIGHT) {
    logger.info('DEV_LIGHT_START: serving existing DB data; skipping refresh loops (price/deals/news) and notification jobs')
    return
  }

  startPriceRefreshLoop()
  startNotificationJobs()
  startDealsRefreshLoop()
  startNewsWarmup()
}

initSentry()

process.on('unhandledRejection', (reason) => {
  logger.error({ error: reason instanceof Error ? reason.message : reason }, 'Unhandled promise rejection (non-fatal)')
})

createApp().listen(env.PORT, () => {
  logger.info(`PlayWise server running at http://localhost:${env.PORT}`)
})

startBackgroundJobs()
setTimeout(() => void refreshSiteStats(), FIRST_STATS_REFRESH_DELAY_MS)
setInterval(() => void refreshSiteStats(), STATS_REFRESH_INTERVAL_MS).unref()
void connectDatabase()
