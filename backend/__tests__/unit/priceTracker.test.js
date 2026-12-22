const { env } = require('../../lib/env')
// the tracker reads the key when it loads
env.ITAD_API_KEY = 'test-key'
const { getPriceSnapshot } = require('../../utils/priceTracker')

const originalFetch = globalThis.fetch
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

function change(days, store, amount, currency) {
  const price = { amount, currency }
  return { timestamp: daysAgo(days), shop: { name: store }, deal: { price, regular: price, cut: 0 } }
}

function mockProvider({ price, history }) {
  const replies = {
    '/lookup/id/title/v1': { Hades: 'hades-id' },
    '/games/overview/v2': { prices: [{ id: 'hades-id', lowest: { shop: { name: 'Steam' }, price, regular: price, cut: 0 } }] },
    '/games/prices/v3': [{ id: 'hades-id', deals: [{ shop: { name: 'Steam' }, price, regular: price, cut: 0 }] }],
    '/games/history/v2': history
  }
  globalThis.fetch = async (url) => ({ ok: true, json: async () => replies[new URL(url).pathname] })
}

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('getPriceSnapshot', () => {
  it('leaves out history in another currency, so a dollar price is never read as a price drop', async () => {
    mockProvider({
      price: { amount: 1100, currency: 'INR' },
      history: [
        change(60, 'Steam', 1100, 'INR'),
        change(40, 'WinGameStore', 24.99, 'USD'),
        change(20, 'Steam', 1100, 'INR'),
        change(10, 'GamesPlanet FR', 22.99, 'EUR'),
        change(1, 'Steam', 1100, 'INR')
      ]
    })

    const { history, timing } = await getPriceSnapshot('hades', { title: 'Hades' })

    expect(history.points.map((point) => point.amount)).toEqual([1100, 1100, 1100])
    expect(timing.stats.daysSinceLastSale).toBeNull()
    expect(timing.stats.average90Amount).toBe(1100)
  })
})
