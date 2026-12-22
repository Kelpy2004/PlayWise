const { env } = require('../lib/env')
const { logger } = require('../lib/logger')
const { getPrisma } = require('../lib/prisma')
const { getDeals } = require('./dealsAggregator')
const { findFailingRecipients, sendTypedNotification } = require('./notificationService')

function isFree(deal) {
  return deal.type === 'FREE_GAME' || deal.type === 'MISSION_FREE'
}

function isWanted(subscription, deal) {
  if (isFree(deal)) return subscription.notifyFreeGames
  return subscription.notifyDiscounts && (deal.discountPct || 0) >= subscription.minDiscountPct
}

function isNewDeal(deal, lastNotifiedAt) {
  return !lastNotifiedAt || new Date(deal.createdAt) > lastNotifiedAt
}

async function runDealNotificationCycle() {
  const prisma = getPrisma()
  const subscriptions = await prisma.dealSubscription.findMany({
    where: { isActive: true },
    take: env.NOTIFICATION_BATCH_LIMIT
  })
  if (!subscriptions.length) return

  const deals = await getDeals()
  const failing = await findFailingRecipients([...new Set(subscriptions.map((subscription) => subscription.email))])

  let sentCount = 0
  for (const subscription of subscriptions) {
    if (failing.has(subscription.email)) continue

    const newDeals = deals.filter((deal) => isWanted(subscription, deal) && isNewDeal(deal, subscription.lastNotifiedAt))
    if (!newDeals.length) continue

    const freeGames = newDeals.filter(isFree)
    const discounts = newDeals.filter((deal) => !isFree(deal))
    const sent = await sendTypedNotification({
      type: 'DEAL_ALERT',
      email: subscription.email,
      userId: subscription.userId,
      payload: {
        freeGames: freeGames.slice(0, 10).map(({ title, store, url, endsAt }) => ({ title, store, url, endsAt })),
        discounts: discounts.slice(0, 10).map(({ title, store, discountPct, dealPrice, originalPrice, currency, url }) => ({
          title, store, discountPct, dealPrice, originalPrice, currency, url
        })),
        totalFree: freeGames.length,
        totalDiscounts: discounts.length
      }
    })
    if (!sent) {
      failing.add(subscription.email)
      continue
    }

    await prisma.dealSubscription.update({
      where: { id: subscription.id },
      data: { lastNotifiedAt: new Date() }
    })
    sentCount++
  }

  if (sentCount) logger.info({ sent: sentCount }, 'Deal notifications dispatched')
}

module.exports = {
  runDealNotificationCycle
}
