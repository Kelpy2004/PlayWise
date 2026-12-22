const express = require('express')
const { z } = require('zod')

const { ApiError, asyncHandler } = require('../lib/http')
const { getPrisma, isDatabaseReady } = require('../lib/prisma')
const { verifyUnsubscribeToken } = require('../lib/tokens')
const { validateBody } = require('../middleware/validate')

const router = express.Router()

const ALERT_TABLES = {
  deals: 'dealSubscription',
  price: 'priceAlert',
  tournaments: 'tournamentSubscription'
}

const unsubscribeSchema = z.object({ token: z.string() })

// there is no GET version on purpose, mail scanners open every link they find
router.post(
  '/',
  validateBody(unsubscribeSchema),
  asyncHandler(async (req, res) => {
    const link = verifyUnsubscribeToken(req.validatedBody.token)
    if (!link) {
      throw new ApiError(400, 'This link is broken or too old. Please use the one in your newest alert email.')
    }
    if (!isDatabaseReady()) {
      throw new ApiError(503, 'Could not turn off your alerts right now. Please try again in a few minutes.')
    }

    const { email, alerts } = link
    await getPrisma()[ALERT_TABLES[alerts]].updateMany({
      where: { email, isActive: true },
      data: { isActive: false }
    })

    res.json({ email, alerts })
  })
)

module.exports = router
