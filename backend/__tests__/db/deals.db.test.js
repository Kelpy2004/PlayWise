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
