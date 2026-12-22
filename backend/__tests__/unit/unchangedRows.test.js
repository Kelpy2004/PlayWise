const prismaClient = require('../../lib/prisma')
const igdbCatalog = require('../../utils/igdbCatalog')

let database = null
let igdbGames = []
prismaClient.isDatabaseReady = () => Boolean(database)
prismaClient.getPrisma = () => database
igdbCatalog.getTopRatedGames = async () => igdbGames

const { refreshDeals } = require('../../utils/dealsAggregator')
const { syncExpandedCatalogToDatabase } = require('../../utils/gameCatalog')
const { syncProviderTournaments } = require('../../utils/tournamentCatalog')

const MINUTE = 60 * 1000
const minutesAgo = (minutes) => new Date(Date.now() - minutes * MINUTE)

function fakeTable(keyField) {
  const rows = new Map()
  const table = {
    rows,
    saved: [],
    findMany: async () => [...rows.values()],
    findFirst: async () => [...rows.values()].sort((a, b) => b.updatedAt - a.updatedAt)[0] || null,
    updateMany: async () => ({ count: 0 }),
    upsert: async ({ where, create, update }) => {
      const key = where[keyField]
      const fields = rows.has(key) ? update : create
      // postgres returns json keys in its own order, so the copy is stored reversed
      const json = Object.fromEntries(
        ['payload', 'metadata']
          .filter((name) => fields[name])
          .map((name) => [name, Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(fields[name]))).reverse())])
      )
      rows.set(key, { ...rows.get(key), ...fields, ...json, updatedAt: new Date() })
      table.saved.push(key)
    }
  }
  return table
}

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  database = null
})

describe('syncProviderTournaments', () => {
  const finals = {
    slug: 'finals',
    title: 'Finals',
    gameSlug: 'valorant',
    status: 'UPCOMING',
    startsAt: '2026-12-25T10:00:00.000Z',
    endsAt: null,
    metadata: { provider: 'start.gg', videogame: 'Valorant' }
  }
  const qualifier = { ...finals, slug: 'qualifier', title: 'Qualifier' }

  it('only saves the tournaments that are new or changed', async () => {
    const tournament = fakeTable('slug')
    await syncProviderTournaments({ tournament }, [finals, qualifier])
    expect(tournament.saved).toEqual(['finals', 'qualifier'])

    tournament.saved = []
    await syncProviderTournaments({ tournament }, [finals, qualifier])
    expect(tournament.saved).toEqual([])

    await syncProviderTournaments({ tournament }, [{ ...finals, status: 'LIVE_NOW' }, qualifier])
    expect(tournament.saved).toEqual(['finals'])
  })

  it('still tries to save when the saved rows cannot be read', async () => {
    const tournament = fakeTable('slug')
    tournament.findMany = async () => {
      throw new Error('read failed')
    }

    await syncProviderTournaments({ tournament }, [finals])
    expect(tournament.saved).toEqual(['finals'])
  })
})

describe('refreshDeals', () => {
  const steamSale = (finalPrice) => async (url) => {
    if (!String(url).includes('featuredcategories')) throw new Error('store is down')
    const item = { id: 7, name: 'On Sale', discount_percent: 80, original_price: 5000, final_price: finalPrice }
    return Response.json({ specials: { items: [item] } })
  }

  it('saves a deal when its price changes', async () => {
    const deal = fakeTable('externalId')
    database = { deal }
    globalThis.fetch = steamSale(1000)
    await refreshDeals()
    const [externalId] = deal.saved
    expect(deal.saved).toHaveLength(1)

    await refreshDeals()
    expect(deal.saved).toHaveLength(1)

    globalThis.fetch = steamSale(900)
    await refreshDeals()
    expect(deal.saved).toHaveLength(2)
    expect(deal.rows.get(externalId).dealPrice).toBe(9)
  })

  it('saves an unchanged deal again well before the two hour limit that hides it', async () => {
    const deal = fakeTable('externalId')
    database = { deal }
    globalThis.fetch = steamSale(1000)
    await refreshDeals()
    const [externalId] = deal.saved

    deal.rows.get(externalId).updatedAt = minutesAgo(31)
    await refreshDeals()
    expect(deal.saved).toHaveLength(2)
  })
})

describe('syncExpandedCatalogToDatabase', () => {
  it('only saves changed games, plus one that marks the sync as done', async () => {
    const game = fakeTable('slug')
    database = { game, $transaction: (writes) => Promise.all(writes) }
    igdbGames = ['alpha', 'beta', 'gamma'].map((slug) => ({
      slug,
      title: slug,
      genres: ['Action'],
      popularityScore: 50.5,
      releaseTimestamp: '2020-09-17T00:00:00.000Z',
      publisher: undefined
    }))
    const makeSyncDue = () => game.rows.forEach((row) => { row.updatedAt = minutesAgo(13 * 60) })

    await syncExpandedCatalogToDatabase()
    expect(game.saved).toEqual(['alpha', 'beta', 'gamma'])

    game.saved = []
    makeSyncDue()
    igdbGames = igdbGames.map((entry) => (entry.slug === 'gamma' ? { ...entry, popularityScore: 60 } : entry))
    await syncExpandedCatalogToDatabase()
    expect(game.saved).toEqual(['alpha', 'gamma'])

    game.saved = []
    await syncExpandedCatalogToDatabase()
    expect(game.saved).toEqual([])
  })
})
