const { logger } = require('./logger')

const FIRST_RETRY_DELAY_MS = 2_000
const MAX_RETRY_DELAY_MS = 60_000

async function connectWithRetry(connect) {
  let delay = FIRST_RETRY_DELAY_MS

  for (;;) {
    try {
      return await connect()
    } catch (error) {
      logger.error({ error }, `Database connection failed, serving demo data and retrying in ${delay / 1000}s.`)
    }

    await new Promise((resolve) => setTimeout(resolve, delay))
    delay = Math.min(delay * 2, MAX_RETRY_DELAY_MS)
  }
}

module.exports = { connectWithRetry }
