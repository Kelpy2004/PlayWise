const { env } = require('../lib/env')
const { logger } = require('../lib/logger')
const { isDatabaseReady } = require('../lib/prisma')
const { runDealNotificationCycle } = require('./dealNotificationJob')
const { canSendEmail } = require('./emailService')
const { runPriceAlertCycle } = require('./priceAlertJob')
const { runTournamentNotificationCycle } = require('./tournamentNotificationJob')

// a slow mail server can make a run outlast its interval, and two runs at once would send duplicates
function skipWhileRunning(job, label) {
  let running = false
  return async () => {
    if (running) return
    running = true
    try {
      await job()
    } catch (error) {
      logger.error({ error }, `${label} failed`)
    } finally {
      running = false
    }
  }
}

function runEvery(intervalMs, job, label) {
  const run = skipWhileRunning(job, label)
  const tick = () => {
    if (isDatabaseReady()) void run()
  }
  setInterval(tick, intervalMs).unref()
  tick()
}

function startNotificationJobs() {
  if (!canSendEmail()) {
    logger.warn('Email is not configured, so alert emails are off')
    return
  }

  const soonWindowMs = env.TOURNAMENT_SOON_WINDOW_MINUTES * 60 * 1000
  const tournamentIntervalMs = Math.min(Math.max(30 * 1000, env.TOURNAMENT_JOB_INTERVAL_MS), soonWindowMs / 2)

  runEvery(Math.max(30 * 1000, env.PRICE_ALERT_JOB_INTERVAL_MS), runPriceAlertCycle, 'Price alert job')
  runEvery(tournamentIntervalMs, runTournamentNotificationCycle, 'Tournament alert job')
  runEvery(Math.max(60 * 1000, env.DEALS_JOB_INTERVAL_MS), runDealNotificationCycle, 'Deal alert job')
  logger.info('Notification jobs started (price alerts, tournaments, deals)')
}

module.exports = {
  skipWhileRunning,
  startNotificationJobs
}
