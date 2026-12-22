const gameCatalog = require('../../utils/gameCatalog')
const igdbCatalog = require('../../utils/igdbCatalog')

const { loadGames } = gameCatalog
const { findIgdbGamesNamed, searchIgdb } = igdbCatalog

const catalogue = [
  { slug: 'stray', title: 'Stray', imdbPopularityRank: 40 },
  { slug: 'elden-ring', title: 'Elden Ring', imdbPopularityRank: 2 },
  { slug: 'tunic', title: 'Tunic' }
]
let askedIgdb
let igdbAnswer

gameCatalog.loadGames = async () => catalogue
igdbCatalog.searchIgdb = async (text) => {
  askedIgdb.push(text)
  return igdbAnswer()
}
igdbCatalog.findIgdbGamesNamed = async (words) => (words.includes('zelda') ? [{ slug: 'zelda-tears', title: 'Zelda: Tears of the Kingdom' }, { slug: 'zelda-ii', title: 'Zelda II' }] : [])
const { searchGames } = require('../../utils/gameSearch')

beforeEach(() => {
  askedIgdb = []
  igdbAnswer = () => []
})

afterAll(() => {
  gameCatalog.loadGames = loadGames
  Object.assign(igdbCatalog, { findIgdbGamesNamed, searchIgdb })
})

const slugs = (result) => result.games.map((game) => game.slug)

describe('searchGames', () => {
  it('answers from the catalogue when the game is in it', async () => {
    const result = await searchGames('elden ring')

    expect(result.match).toBe('found')
    expect(slugs(result)).toEqual(['elden-ring'])
    expect(askedIgdb).toEqual([])
  })

  it('asks IGDB for a game the catalogue does not have', async () => {
    igdbAnswer = () => [{ slug: 'mario-kart-8', title: 'Mario Kart 8' }, { slug: 'stray', title: 'Stray' }]

    const result = await searchGames('mario kart')

    expect(result.match).toBe('found')
    expect(slugs(result)).toEqual(['mario-kart-8', 'stray'])
    expect(result.games[1]).toBe(catalogue[0])
  })

  it('forgives a typo in a game only IGDB has', async () => {
    const result = await searchGames('zelda tears of the kingdm')

    expect(result.match).toBe('close')
    expect(slugs(result)).toEqual(['zelda-tears'])
  })

  it('says so when the matches are only close', async () => {
    const result = await searchGames('elden rign')

    expect(result.match).toBe('close')
    expect(slugs(result)).toEqual(['elden-ring'])
  })

  it('offers popular games when nothing is close, also when IGDB is down', async () => {
    igdbAnswer = () => { throw new Error('IGDB is down') }

    const result = await searchGames('qqqq zzzz')

    expect(result.match).toBe('popular')
    expect(slugs(result)).toEqual(['elden-ring', 'stray', 'tunic'])
  })
})
