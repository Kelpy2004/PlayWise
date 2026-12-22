const { getPrisma, isDatabaseReady } = require('../lib/prisma')
const { loadGames } = require('../utils/gameCatalog')
const { resolveGameIdentity } = require('../utils/gameResolver')
const {
  getRuntimeDealSubscriptions,
  getRuntimeFavorites,
  getRuntimePriceAlerts,
  getRuntimeTournamentSubscriptions
} = require('../utils/runtimeStore')

async function loadGameCards(slugs) {
  const catalog = new Map((await loadGames()).map((game) => [game.slug, game]))
  const cards = await Promise.all(
    [...new Set(slugs)].map(async (slug) => {
      const game = catalog.get(slug) || (await resolveGameIdentity(slug).catch(() => null))?.game
      // tournament games come from other sites and may not be in the catalogue
      const title = game?.title || slug.replaceAll('-', ' ')
      return [slug, { slug, title, year: game?.year || null, image: game?.image || null }]
    })
  )
  return new Map(cards)
}

function loadSavedRows(userId) {
  if (!isDatabaseReady()) {
    return [
      getRuntimeFavorites(userId),
      getRuntimePriceAlerts(userId).filter((alert) => alert.isActive),
      getRuntimeTournamentSubscriptions(userId).filter((alert) => alert.isActive),
      getRuntimeDealSubscriptions(userId).length
    ]
  }

  const prisma = getPrisma()
  const active = { where: { userId, isActive: true }, orderBy: { createdAt: 'desc' } }
  return Promise.all([
    prisma.favoriteGame.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    prisma.priceAlert.findMany(active),
    prisma.tournamentSubscription.findMany(active),
    prisma.dealSubscription.count({ where: active.where })
  ])
}

async function loadAccountOverview(userId) {
  const [favorites, priceAlerts, tournamentAlerts, dealAlerts] = await loadSavedRows(userId)
  const slugs = [...favorites, ...priceAlerts, ...tournamentAlerts].map((row) => row.gameSlug).filter(Boolean)
  const cards = await loadGameCards(slugs)
  const toAlert = ({ id, gameSlug }) => ({ id, gameSlug: gameSlug || null, title: cards.get(gameSlug)?.title || null })

  return {
    wishlist: favorites.map((favorite) => cards.get(favorite.gameSlug)),
    priceAlerts: priceAlerts.map(toAlert),
    tournamentAlerts: tournamentAlerts.map(toAlert),
    dealAlerts: dealAlerts > 0
  }
}

async function exportAccount(userId) {
  const { username, email, role, avatarUrl, createdAt, ...stored } = await getPrisma().user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      username: true,
      email: true,
      role: true,
      avatarUrl: true,
      createdAt: true,
      providerAccounts: { select: { provider: true, email: true, displayName: true, createdAt: true } },
      favoriteGames: { select: { gameSlug: true, createdAt: true } },
      gameReactions: { select: { gameSlug: true, reaction: true, createdAt: true } },
      comments: { select: { gameSlug: true, message: true, likeCount: true, dislikeCount: true, createdAt: true } },
      commentReactions: { select: { commentId: true, reaction: true, createdAt: true } },
      priceAlerts: { select: { gameSlug: true, email: true, isActive: true, createdAt: true } },
      tournamentSubscriptions: { select: { scope: true, gameSlug: true, email: true, isActive: true, createdAt: true } },
      dealSubscriptions: { select: { email: true, minDiscountPct: true, isActive: true, createdAt: true } },
      newsletterRecords: { select: { email: true, isSubscribed: true, subscribedAt: true } },
      notificationDeliveries: { select: { type: true, recipientEmail: true, gameSlug: true, status: true, createdAt: true } },
      gameViews: { select: { gameSlug: true, createdAt: true } },
      recommendationRuns: { select: { gameSlug: true, decision: true, createdAt: true } },
      telemetryEvents: { select: { category: true, action: true, label: true, path: true, meta: true, createdAt: true } }
    }
  })
  return { account: { username, email, role, avatarUrl, createdAt }, ...stored }
}

async function deleteAccount(userId) {
  const prisma = getPrisma()
  const owned = { where: { userId } }
  const reactedWith = (reaction) => ({ reactions: { some: { userId, reaction } } })

  await prisma.$transaction([
    prisma.comment.deleteMany(owned),
    // the counts are stored on the comment, so removing a reaction does not change them
    prisma.comment.updateMany({ where: reactedWith('LIKE'), data: { likeCount: { decrement: 1 } } }),
    prisma.comment.updateMany({ where: reactedWith('DISLIKE'), data: { dislikeCount: { decrement: 1 } } }),
    prisma.priceAlert.deleteMany(owned),
    prisma.tournamentSubscription.deleteMany(owned),
    prisma.dealSubscription.deleteMany(owned),
    prisma.newsletterSubscriber.deleteMany(owned),
    prisma.notificationDelivery.deleteMany(owned),
    prisma.gameView.deleteMany(owned),
    prisma.recommendationSnapshot.deleteMany(owned),
    prisma.telemetryEvent.deleteMany(owned),
    // favorites, reactions and sign-in links go with the user
    prisma.user.delete({ where: { id: userId } })
  ])
}

module.exports = {
  deleteAccount,
  exportAccount,
  loadAccountOverview
}
