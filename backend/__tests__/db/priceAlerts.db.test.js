// read once when the tracker loads
process.env.ITAD_API_KEY = 'test-key'
process.env.PRICE_CACHE_MS = '0'

const { env } = require('../../lib/env')
const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { runPriceAlertCycle } = require('../../utils/priceAlertJob')
const { resetDatabase } = require('./helpers')

const originalFetch = globalThis.fetch
let emails
let rupees
let emailStatus

// rupees is what the main price source answers, null means it is down
globalThis.fetch = async (url, options) => {
  const { hostname, pathname, searchParams } = new URL(url)

  if (hostname === 'api.brevo.com') {
    emails.push(JSON.parse(options.body))
    return Response.json({ messageId: 'm' }, { status: emailStatus })
  }
  if (hostname === 'www.cheapshark.com') {
    if (pathname.endsWith('/stores')) return Response.json([{ storeID: '1', storeName: 'Steam' }])
    if (searchParams.has('title')) return Response.json([{ gameID: '7' }])
    return Response.json({ deals: [{ storeID: '1', price: '20', retailPrice: '40' }] })
  }
  if (rupees === null) return new Response('down', { status: 503 })
  if (pathname.startsWith('/lookup')) return Response.json({ 'Elden Ring': 'game-id' })
  if (pathname.startsWith('/games/prices')) {
    const price = { amount: rupees, currency: 'INR' }
    return Response.json([{ id: 'game-id', deals: [{ shop: { name: 'Steam' }, price, regular: price, cut: 0 }] }])
  }
  return Response.json([])
}

async function checkPrices(...prices) {
  for (const price of prices) {
    rupees = price
    await runPriceAlertCycle()
  }
}

beforeAll(connectPrisma)
afterAll(async () => {
  globalThis.fetch = originalFetch
  await disconnectPrisma()
})

beforeEach(async () => {
  await resetDatabase()
  emails = []
  emailStatus = 201
  Object.assign(env, { EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'hello@playwise.dev', BREVO_API_KEY: 'test-key' })
  await getPrisma().game.create({ data: { slug: 'elden-ring', title: 'Elden Ring', payload: {} } })
  await getPrisma().priceAlert.create({ data: { email: 'fan@playwise.dev', gameSlug: 'elden-ring' } })
})

describe('price alert emails', () => {
  it('sends one email when the price drops', async () => {
    await checkPrices(4000, 4000, 2000, 2000)

    expect(emails).toHaveLength(1)
    expect(emails[0].htmlContent).toContain('Elden Ring')
  })

  it('stays quiet when the price goes up', async () => {
    await checkPrices(2000, 4000)

    expect(emails).toHaveLength(0)
  })

  it('writes again when a later sale has the same price', async () => {
    await checkPrices(4000, 2000, 4000, 2000)

    expect(emails).toHaveLength(2)
  })

  it('writes once while the price stays under the target', async () => {
    await getPrisma().priceAlert.updateMany({ data: { targetPrice: 2500 } })

    await checkPrices(2000, 2000)

    expect(emails).toHaveLength(1)
  })

  it('does not take the dollar price of the backup source for a drop', async () => {
    // a game no other test asked about, so the tracker has no earlier price to fall back on
    await getPrisma().priceAlert.updateMany({ data: { gameSlug: 'dishonored', lastSeenPrice: 4000 } })

    await checkPrices(null)

    expect(emails).toHaveLength(0)
    expect((await getPrisma().priceAlert.findFirst()).lastSeenPrice).toBe(4000)
  })

  it('keeps the drop for later when the email fails', async () => {
    await checkPrices(4000)
    emailStatus = 500
    await checkPrices(2000)

    expect((await getPrisma().priceAlert.findFirst()).lastSeenPrice).toBe(4000)
  })
})
