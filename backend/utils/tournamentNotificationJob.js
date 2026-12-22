const { env } = require('../lib/env')
const { getPrisma } = require('../lib/prisma')
const { findFailingRecipients, sendTournamentDigest } = require('./notificationService')
const { loadTournaments } = require('./tournamentCatalog')

const DIGEST_GAP_MS = 60 * 60 * 1000

function tokenSet(value) {
  const tokens = String(value || '').toLowerCase().split(/[^a-z0-9]+/)
  return new Set(tokens.filter((token) => token.length > 2))
}

// providers name the same game differently, but one shared word is not enough ("apex-legends", "league-of-legends")
function isSameGame(left, right) {
  const [shorter, longer] = [tokenSet(left), tokenSet(right)].sort((a, b) => a.size - b.size)
  return shorter.size > 0 && [...shorter].every((token) => longer.has(token))
}

function subscriptionMatches(subscription, tournament) {
  if (subscription.scope === 'ALL') return true
  if (!subscription.gameSlug) return false
  return (
    subscription.gameSlug === tournament.gameSlug ||
    isSameGame(subscription.gameSlug, tournament.gameSlug) ||
    isSameGame(subscription.gameSlug, tournament.metadata?.videogame)
  )
}

function findAnnouncements(tournaments, now) {
  const soonLimit = now.getTime() + env.TOURNAMENT_SOON_WINDOW_MINUTES * 60 * 1000

  // rows served from the fallback have no id, so there would be no way to tell they were already sent
  return tournaments
    .filter((tournament) => tournament.id && new Date(tournament.startsAt).getTime() <= soonLimit)
    .map((tournament) => ({
      type: tournament.status === 'LIVE_NOW' ? 'TOURNAMENT_LIVE' : 'TOURNAMENT_SOON',
      tournament
    }))
}

function sentKey(type, email, tournamentId) {
  return `${type}::${email}::${tournamentId}`
}

async function findSentKeys(announcements, emails) {
  const deliveries = await getPrisma().notificationDelivery.findMany({
    where: {
      status: 'SENT',
      recipientEmail: { in: emails },
      tournamentId: { in: announcements.map(({ tournament }) => tournament.id) }
    },
    select: { type: true, recipientEmail: true, tournamentId: true }
  })
  return new Set(deliveries.map((entry) => sentKey(entry.type, entry.recipientEmail, entry.tournamentId)))
}

async function runTournamentNotificationCycle() {
  const prisma = getPrisma()
  const subscriptions = await prisma.tournamentSubscription.findMany({ where: { isActive: true }, take: 500 })
  if (!subscriptions.length) return

  const now = new Date()
  const announcements = findAnnouncements(await loadTournaments({ limit: 300 }), now)
  if (!announcements.length) return

  const emails = [...new Set(subscriptions.map((subscription) => subscription.email))]
  const sentKeys = await findSentKeys(announcements, emails)
  const failing = await findFailingRecipients(emails)

  for (const subscription of subscriptions) {
    const { email } = subscription
    const lastDigestAt = Math.max(subscription.lastSoonNotifiedAt || 0, subscription.lastLiveNotifiedAt || 0)
    if (failing.has(email) || now - lastDigestAt < DIGEST_GAP_MS) continue

    const unsent = announcements.filter(
      ({ type, tournament }) =>
        subscriptionMatches(subscription, tournament) && !sentKeys.has(sentKey(type, email, tournament.id))
    )
    if (!unsent.length) continue

    const sent = await sendTournamentDigest({ email, userId: subscription.userId, announcements: unsent })
    if (!sent) {
      failing.add(email)
      continue
    }

    unsent.forEach(({ type, tournament }) => sentKeys.add(sentKey(type, email, tournament.id)))
    await prisma.tournamentSubscription.update({
      where: { id: subscription.id },
      data: {
        ...(unsent.some(({ type }) => type === 'TOURNAMENT_SOON') ? { lastSoonNotifiedAt: now } : {}),
        ...(unsent.some(({ type }) => type === 'TOURNAMENT_LIVE') ? { lastLiveNotifiedAt: now } : {})
      }
    })
  }
}

module.exports = {
  runTournamentNotificationCycle
}
