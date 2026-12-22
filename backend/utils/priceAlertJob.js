const { env } = require('../lib/env')
const { getPrisma } = require('../lib/prisma')
const { BACKUP_SOURCE } = require('./cheapShark')
const { loadGames } = require('./gameCatalog')
const { getPriceSnapshot } = require('./priceTracker')
const { findFailingRecipients, sendTypedNotification } = require('./notificationService')

function resolveCurrentAmount(snapshot) {
  if (typeof snapshot?.bestDeal?.amount === 'number') {
    return snapshot.bestDeal.amount
  }

  const pricedStores = (snapshot?.stores || [])
    .map((store) => store?.amount)
    .filter((amount) => typeof amount === 'number')

  if (!pricedStores.length) return null
  return Math.min(...pricedStores)
}

function getAlertType(alert, currentAmount) {
  if (alert.lastNotifiedPrice === currentAmount && alert.lastSeenPrice === currentAmount) return null
  if (typeof alert.targetPrice === 'number' && currentAmount <= alert.targetPrice) return 'PRICE_TARGET'
  if (typeof alert.lastSeenPrice === 'number' && currentAmount < alert.lastSeenPrice) return 'PRICE_DROP'
  return null
}

async function runPriceAlertCycle() {
  const prisma = getPrisma()
  const alerts = await prisma.priceAlert.findMany({
    where: { isActive: true },
    take: env.NOTIFICATION_BATCH_LIMIT
  })
  if (!alerts.length) return

  const titleBySlug = new Map((await loadGames()).map((game) => [game.slug, game.title]))
  const failing = await findFailingRecipients([...new Set(alerts.map((alert) => alert.email))])

  for (const alert of alerts) {
    // leaving the alert untouched keeps the price drop pending until email works again
    if (failing.has(alert.email)) continue

    const gameTitle = titleBySlug.get(alert.gameSlug)
    const snapshot = await getPriceSnapshot(alert.gameSlug, { title: gameTitle })
    // the backup answers in dollars, which looks like a huge drop next to a rupee price
    if (env.ITAD_API_KEY && snapshot.source === BACKUP_SOURCE) continue

    const currentAmount = resolveCurrentAmount(snapshot)
    if (currentAmount === null) continue

    const type = getAlertType(alert, currentAmount)
    if (type) {
      const sent = await sendTypedNotification({
        type,
        email: alert.email,
        userId: alert.userId,
        gameSlug: alert.gameSlug,
        payload: {
          gameTitle: gameTitle || alert.gameSlug,
          gameSlug: alert.gameSlug,
          currentPrice: snapshot.bestDeal?.currentPrice || String(currentAmount),
          targetPrice: alert.targetPrice,
          reason: type === 'PRICE_TARGET' ? 'TARGET_REACHED' : 'PRICE_DROPPED'
        }
      })
      if (!sent) {
        failing.add(alert.email)
        continue
      }
    }

    await prisma.priceAlert.update({
      where: { id: alert.id },
      data: {
        lastSeenPrice: currentAmount,
        ...(type ? { lastNotifiedPrice: currentAmount, lastTriggeredAt: new Date() } : {})
      }
    })
  }
}

module.exports = {
  runPriceAlertCycle
}
