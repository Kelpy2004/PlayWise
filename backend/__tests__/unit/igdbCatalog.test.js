const { env } = require('../../lib/env')
const { getCoversBySlug, getTopRatedGameBySlug, searchIgdb, transformIgdbGame } = require('../../utils/igdbCatalog')

const twitch = { url: 'https://www.twitch.tv/directory/game/Hollow%20Knight', type: 6 }

describe('transformIgdbGame stores', () => {
  const storesFor = (publisher) =>
    transformIgdbGame({ name: 'x', slug: 'x', involved_companies: [{ publisher: true, company: { name: publisher } }] }).stores

  it('matches publishers by whole words', () => {
    expect(storesFor('EA Games')).toEqual(['EA'])
    expect(storesFor('Electronic Arts')).toEqual(['EA'])
    expect(storesFor('Ubisoft Montreal')).toEqual(['Ubisoft Store'])
    expect(storesFor('Team Cherry')).toEqual([])
  })
})

describe('transformIgdbGame links', () => {
  it('reads store links and the official site from the website type', () => {
    const game = transformIgdbGame({
      name: 'Hollow Knight',
      slug: 'hollow-knight',
      websites: [
        twitch,
        { url: 'https://www.gog.com/game/hollow_knight', type: 17 },
        { url: 'https://store.steampowered.com/app/367520', type: 13 },
        { url: 'https://hollowknight.com/', type: 1 }
      ]
    })

    expect(game.officialSite).toBe('https://hollowknight.com/')
    expect(game.stores).toEqual(['Steam'])
    expect(game.storeLinks.map((link) => link.label)).toEqual(['GOG', 'Steam', 'Official site'])
  })

  it('does not call another page the official site', () => {
    expect(transformIgdbGame({ name: 'Hollow Knight', slug: 'hollow-knight', websites: [twitch] }).officialSite).toBeNull()
  })
})

describe('looking up games by slug', () => {
  const originalFetch = globalThis.fetch
  const { IGDB_CLIENT_ID, IGDB_CLIENT_SECRET } = env

  beforeEach(() => {
    Object.assign(env, { IGDB_CLIENT_ID: 'id', IGDB_CLIENT_SECRET: 'secret' })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    Object.assign(env, { IGDB_CLIENT_ID, IGDB_CLIENT_SECRET })
  })

  function mockIgdb(games) {
    const queries = []
    globalThis.fetch = async (url, { body }) => {
      if (url.includes('oauth2/token')) return Response.json({ access_token: 'token', expires_in: 3600 })
      queries.push(body)
      return Response.json(games)
    }
    return queries
  }

  it('asks IGDB for the one game instead of downloading the catalog', async () => {
    const queries = mockIgdb([{ id: 1, name: 'Tunic', slug: 'tunic' }])

    const game = await getTopRatedGameBySlug('tunic')

    expect(game.title).toBe('Tunic')
    expect(queries).toHaveLength(1)
    expect(queries[0]).toContain('slug = "tunic"')
  })

  it('gives up after one request when IGDB does not know the game', async () => {
    const queries = mockIgdb([])

    expect(await getTopRatedGameBySlug('not-a-real-game')).toBeNull()
    expect(queries).toHaveLength(1)
  })

  it('keeps quotes in a search from changing the query', async () => {
    const queries = mockIgdb([])

    await searchIgdb('mario"; limit 500; "')

    expect(queries[0]).toContain('search "mario ; limit 500;  ";')
  })

  it('puts the best known search results first', async () => {
    mockIgdb([
      { id: 1, name: 'Mario Kart Tour: Tokyo Tour', slug: 'tokyo-tour' },
      { id: 2, name: 'Mario Kart 8', slug: 'mario-kart-8', total_rating_count: 900 }
    ])

    expect((await searchIgdb('mario kart')).map((game) => game.slug)).toEqual(['mario-kart-8', 'tokyo-tour'])
  })

  it('gets many covers with one request and remembers which games have none', async () => {
    const queries = mockIgdb([{ slug: 'soulcalibur-ii', cover: { image_id: 'abc' } }])

    const first = await getCoversBySlug(['soulcalibur-ii', 'kog'])
    const second = await getCoversBySlug(['kog', 'soulcalibur-ii'])

    expect([...first]).toEqual([['soulcalibur-ii', 'https://images.igdb.com/igdb/image/upload/t_cover_big/abc.jpg']])
    expect([...second]).toEqual([...first])
    expect(queries).toHaveLength(1)
  })
})
