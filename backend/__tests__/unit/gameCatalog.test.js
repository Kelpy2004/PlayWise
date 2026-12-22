const { loadGameBySlug } = require('../../utils/gameCatalog')

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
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
