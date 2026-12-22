const { TRACK_RECORD, buildTimingInsight } = require('../../utils/priceIntelligence')

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
const point = (days, amount) => ({ amount, regularAmount: 1000, cut: 100 - amount / 10, store: 'Steam', timestamp: daysAgo(days) })
// half price every two months, last time 55 days ago
const history = [point(240, 1000), point(180, 500), point(170, 1000), point(120, 500), point(110, 1000), point(60, 500), point(50, 1000)]

describe('buildTimingInsight', () => {
  it('is only as confident as its own estimate', () => {
    const wait = buildTimingInsight({ historyPoints: history, bestDeal: { amount: 1000, cut: 0 }, historicalLow: { amount: 500 } })
    expect(wait.decision).toBe('WAIT_FOR_DROP')
    expect(wait.confidence).toBe(wait.dropProbability)

    const buy = buildTimingInsight({ historyPoints: history, bestDeal: { amount: 500, cut: 50 }, historicalLow: { amount: 500 } })
    expect(buy.decision).toBe('BUY_NOW')
    expect(buy.confidence).toBeCloseTo(1 - buy.dropProbability)
  })

  it('carries the measured track record of its call', () => {
    const wait = buildTimingInsight({ historyPoints: history, bestDeal: { amount: 1000, cut: 0 }, historicalLow: { amount: 500 } })
    expect(wait.trackRecord).toBe(TRACK_RECORD.WAIT_FOR_DROP)
  })

  it('has no track record to show without a price history', () => {
    const timing = buildTimingInsight({ bestDeal: { amount: 500 }, historicalLow: { amount: 500 } })
    expect(timing.decision).toBe('BUY_NOW')
    expect(timing.trackRecord).toBeNull()
  })
})
