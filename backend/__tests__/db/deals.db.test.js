const request = require('supertest')

const { createApp } = require('../../app')
const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { expireOldDeals, loadActiveDeals } = require('../../utils/dealsAggregator')
const { resetDatabase } = require('./helpers')

const DAY = 24 * 60 * 60 * 1000
const daysFromNow = (days) => new Date(Date.now() + days * DAY)

function deal(externalId, overrides = {}) {
  return {
    externalId,
    type: 'DISCOUNT',
    title: externalId,
    store: 'Steam',
    dealPrice: 5,
    discountPct: 80,
    url: 'https://example.com',
    source: 'steam',
    ...overrides
  }
}

beforeAll(connectPrisma)
afterAll(disconnectPrisma)
beforeEach(resetDatabase)

describe('expired deals', () => {
  it('hides a deal as soon as it ends', async () => {
    await getPrisma().deal.createMany({
      data: [deal('ended', { endsAt: daysFromNow(-1) }), deal('running', { endsAt: daysFromNow(1) }), deal('open-ended')]
    })

    const titles = (await loadActiveDeals(getPrisma())).map((row) => row.title)

    expect(titles.sort()).toEqual(['open-ended', 'running'])
  })

  it('retires deals the stores stopped listing but keeps admin ones', async () => {
    await getPrisma().deal.createMany({
      data: [
        deal('gone', { updatedAt: daysFromNow(-3) }),
        deal('fresh'),
        deal('picked', { source: 'admin', updatedAt: daysFromNow(-3) })
      ]
    })

    await expireOldDeals(getPrisma())
    const active = await getPrisma().deal.findMany({ where: { isActive: true } })

    expect(active.map((row) => row.title).sort()).toEqual(['fresh', 'picked'])
  })
})

describe('deal emails', () => {
  it('can be turned on and off by a signed-in player', async () => {
    const app = createApp()
    const { body } = await request(app)
      .post('/api/auth/register')
      .send({ username: 'dealfan', email: 'dealfan@playwise.dev', password: 'Str0ng!Pass' })
    const auth = { Authorization: `Bearer ${body.token}` }
    const countActive = async () => (await request(app).get('/api/deals/subscribe').set(auth)).body.subscriptions.length

    await request(app).post('/api/deals/subscribe').set(auth).send({ email: 'dealfan@playwise.dev' })
    expect(await countActive()).toBe(1)

    await request(app).delete('/api/deals/subscribe').set(auth).send({ email: 'dealfan@playwise.dev' })
    expect(await countActive()).toBe(0)
  })
})
