const MIN_TITLE_LENGTH = 4
const PRICE_WORDS = new Set('cheap cheaper cheapest price prices cost costs buy buying sale discount deal deals worth'.split(' '))
const FILLER_WORDS = new Set(
  'a an the is it are of for on in at to i me my you can do does should what whats where when how much best good get find show tell right now today currently please game games any there wait or and'.split(' ')
)

function normalizeWords(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function findMentionedGame(games, message) {
  const question = ` ${normalizeWords(message)} `
  let best = null
  let bestLength = 0

  for (const game of games) {
    const title = normalizeWords(game.title)
    if (title.length < MIN_TITLE_LENGTH || title.length <= bestLength) continue
    // people asking about live tournaments don't mean the game called Live
    if (title === 'live') continue
    if (!question.includes(` ${title} `)) continue
    best = game
    bestLength = title.length
  }
  return best
}

// a game can also go by a slug that differs from its title
function guessGameSlug(message) {
  const words = normalizeWords(message).split(' ')
  if (!words.some((word) => PRICE_WORDS.has(word))) return null
  return words.filter((word) => !PRICE_WORDS.has(word) && !FILLER_WORDS.has(word)).join('-') || null
}

function summarizeDeals(deals) {
  const isFree = (deal) => deal.type === 'FREE_GAME' || deal.dealPrice === 0

  return {
    freeGames: deals.filter(isFree).slice(0, 10).map(({ title, store, endsAt }) => ({ title, store, endsAt })),
    topDiscounts: deals.filter((deal) => !isFree(deal)).slice(0, 15).map((deal) => ({
      title: deal.title,
      store: deal.store,
      price: deal.dealPrice,
      originalPrice: deal.originalPrice,
      discountPct: deal.discountPct,
      currency: deal.currency
    }))
  }
}

function summarizeTournaments(tournaments, gameSlug) {
  const isAsked = (entry) => Boolean(gameSlug) && entry.gameSlug === gameSlug
  const askedFirst = [...tournaments.filter(isAsked), ...tournaments.filter((entry) => !isAsked(entry))]

  return askedFirst.slice(0, 15).map(({ title, status, startsAt, metadata }) => ({
    title,
    status,
    startsAt,
    game: metadata?.videogame || null
  }))
}

// the chat box shows replies as they are, so markdown would appear as stray symbols
function toPlainText(reply) {
  return reply
    .replace(/\*\*/g, '')
    .replace(/^#+\s+/gm, '')
    .replace(/^(\s*)\*\s+/gm, '$1- ')
}

module.exports = { findMentionedGame, guessGameSlug, summarizeDeals, summarizeTournaments, toPlainText }
