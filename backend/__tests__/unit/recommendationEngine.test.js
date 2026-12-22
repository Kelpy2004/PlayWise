const { buildRecommendation } = require('../../utils/recommendationEngine')

const strongGame = { slug: 'strong', valueRating: { score: 9 }, structuredRatings: { story: 9, gameplay: 8.5 } }

describe('buildRecommendation', () => {
  it('waits for a sale when there is not enough signal', async () => {
    const result = await buildRecommendation({ slug: 'unknown' })

    expect(result.decision).toBe('WAIT_FOR_SALE')
  })

  it('recommends buying a highly rated game', async () => {
    const result = await buildRecommendation(strongGame)

    expect(result.decision).toBe('BUY_NOW')
  })

  it('does not claim hardware signals it never checked', async () => {
    const timing = { decision: 'BUY_NOW', confidence: 0.9, summary: 'Price is at its low.' }

    const result = await buildRecommendation(strongGame, { priceSnapshot: { timing } })

    expect(result.summary).not.toMatch(/hardware/i)
    expect(result.reasons.join(' ')).not.toMatch(/hardware/i)
  })
})
