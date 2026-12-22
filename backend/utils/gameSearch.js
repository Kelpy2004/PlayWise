const { logger } = require('../lib/logger')
const { loadGames } = require('./gameCatalog')
const { findIgdbGamesNamed, searchIgdb } = require('./igdbCatalog')
const { createTitleSearch } = require('./titleSearch')

const MAX_RESULTS = 48
const POPULAR_COUNT = 24

let catalogue = null
let popularFirst = []
let searchTitles = null

async function readCatalogue() {
  const games = await loadGames()
  if (games === catalogue) return
  const place = (game) => game.imdbPopularityRank || Number.MAX_SAFE_INTEGER
  popularFirst = [...games].sort((a, b) => place(a) - place(b))
  searchTitles = createTitleSearch(popularFirst)
  catalogue = games
}

async function askIgdb(text) {
  const games = await searchIgdb(text)
  if (games.length) return games

  // one typo is enough for IGDB to find nothing, so look for names with any of the words
  const words = text.split(/\s+/).filter((word) => word.length > 3)
  if (words.length < 2) return []
  return createTitleSearch(await findIgdbGamesNamed(words))(text).map((hit) => hit.game)
}

// match is 'found', 'close' when only similar titles exist, or 'popular' when there is nothing similar
async function searchGames(text) {
  await readCatalogue()
  const answer = (match, games) => ({ match, games: games.slice(0, MAX_RESULTS) })

  const own = searchTitles(text)
  const exact = own.filter((hit) => hit.exact).map((hit) => hit.game)
  if (exact.length) return answer('found', exact)

  const fromIgdb = await askIgdb(text).catch((error) => {
    logger.warn({ error }, 'IGDB search failed.')
    return []
  })
  const ownBySlug = new Map(popularFirst.map((game) => [game.slug, game]))
  const others = fromIgdb.map((game) => ownBySlug.get(game.slug) || game)
  const isExact = createTitleSearch(others)(text).some((hit) => hit.exact)

  const close = own.map((hit) => hit.game)
  const games = [...new Set(isExact ? [...others, ...close] : [...close, ...others])]
  if (games.length) return answer(isExact ? 'found' : 'close', games)
  return answer('popular', popularFirst.slice(0, POPULAR_COUNT))
}

module.exports = { searchGames }
