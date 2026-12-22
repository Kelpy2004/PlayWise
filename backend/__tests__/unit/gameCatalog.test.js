const prismaClient = require('../../lib/prisma')
const { featured } = require('../../../src/data/gameLibrary.json')

let database = null
prismaClient.isDatabaseReady = () => Boolean(database)
prismaClient.getPrisma = () => database

const { loadGameBySlug } = require('../../utils/gameCatalog')

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  database = null
})

// runs first, because the catalog stays in memory once any test has loaded it
describe('loadGameBySlug for a game the database does not have', () => {
  it('checks the bundled games without loading the whole catalog', async () => {
    const findMany = vi.fn().mockResolvedValue([])
    database = { game: { findFirst: async () => null, findMany } }
    const [bundled] = featured

    expect(await loadGameBySlug('not-a-real-game')).toBeNull()
    expect((await loadGameBySlug(bundled.slug)).title).toBe(bundled.title)
    expect(findMany).not.toHaveBeenCalled()
  })
})

describe('loadGameBySlug without a database', () => {
  it('gives a GeForce NOW game the fields the game page reads', async () => {
    globalThis.fetch = async () =>
      Response.json([{ id: 1, title: 'Cloud Quest', status: 'AVAILABLE', genres: ['Action'], store: 'Steam' }])

    const game = await loadGameBySlug('cloud-quest')

    expect(game.genre).toEqual(['Action'])
    expect(game.platform).toEqual(['PC (Microsoft Windows)'])
  })
})
