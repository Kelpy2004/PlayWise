const { dealQualityScore, dedupeDeals, parseSteamItem, readXboxPrice } = require('../../utils/dealsAggregator')

describe('parseSteamItem', () => {
  it('skips new releases that are not on sale', () => {
    const fullPrice = { id: 1, name: 'Full Price', discount_percent: 0, original_price: 7500, final_price: 7500 }
    const freeToPlay = { id: 2, name: 'Free To Play', discount_percent: 0, original_price: null, final_price: 0 }

    expect(parseSteamItem(fullPrice, 1, 'new')).toBeNull()
    expect(parseSteamItem(freeToPlay, 1, 'new')).toBeNull()
  })

  it('keeps a real discount', () => {
    const onSale = { id: 3, name: 'On Sale', discount_percent: 25, original_price: 1000, final_price: 750 }

    expect(parseSteamItem(onSale, 1, 'new')).toMatchObject({ dealPrice: 7.5, originalPrice: 10, currency: 'USD' })
  })
})

describe('readXboxPrice', () => {
  it('does not call a game free when the store sent no price', () => {
    expect(readXboxPrice(undefined)).toBeNull()
    expect(readXboxPrice({ MSRP: 59.99 })).toBeNull()
    expect(readXboxPrice({ ListPrice: 0, MSRP: 0 })).toBeNull()
  })

  it('works out the discount', () => {
    expect(readXboxPrice({ ListPrice: 15, MSRP: 60 })).toEqual({ listPrice: 15, msrp: 60, discountPct: 75 })
  })
})

describe('dealQualityScore', () => {
  it('scores free games highest', () => {
    const free = { type: 'FREE_GAME', discountPct: 100, source: 'steam' }
    const discount = { type: 'DISCOUNT', discountPct: 80, source: 'steam' }
    expect(dealQualityScore(free)).toBeGreaterThan(dealQualityScore(discount))
  })

  it('boosts admin-curated deals by 10', () => {
    const admin = { type: 'DISCOUNT', discountPct: 50, source: 'admin' }
    const auto = { type: 'DISCOUNT', discountPct: 50, source: 'steam' }
    expect(dealQualityScore(admin) - dealQualityScore(auto)).toBe(10)
  })

  it('scores higher discount higher', () => {
    const high = { type: 'DISCOUNT', discountPct: 90, source: 'epic' }
    const low = { type: 'DISCOUNT', discountPct: 30, source: 'epic' }
    expect(dealQualityScore(high)).toBeGreaterThan(dealQualityScore(low))
  })

  it('handles missing fields without crashing', () => {
    expect(dealQualityScore({})).toBe(0)
    expect(dealQualityScore({ type: null })).toBe(0)
  })
})

describe('dedupeDeals', () => {
  it('removes duplicate external IDs', () => {
    const deals = [
      { externalId: 'steam-1', title: 'Game A', store: 'Steam', type: 'DISCOUNT', discountPct: 50 },
      { externalId: 'steam-1', title: 'Game A', store: 'Steam', type: 'DISCOUNT', discountPct: 50 }
    ]
    expect(dedupeDeals(deals)).toHaveLength(1)
  })

  it('removes same title+store even with different IDs', () => {
    const deals = [
      { externalId: 'steam-1', title: 'The Witcher 3', store: 'Steam', type: 'DISCOUNT', discountPct: 50 },
      { externalId: 'steam-2', title: 'The Witcher 3', store: 'Steam', type: 'DISCOUNT', discountPct: 60 }
    ]
    expect(dedupeDeals(deals)).toHaveLength(1)
  })

  it('keeps same title on different stores', () => {
    const deals = [
      { externalId: 'steam-1', title: 'Cyberpunk', store: 'Steam', type: 'DISCOUNT', discountPct: 50 },
      { externalId: 'epic-1', title: 'Cyberpunk', store: 'Epic Games Store', type: 'DISCOUNT', discountPct: 60 }
    ]
    expect(dedupeDeals(deals)).toHaveLength(2)
  })

  it('sorts by quality score descending', () => {
    const deals = [
      { externalId: 'a', title: 'Low', store: 'Steam', type: 'DISCOUNT', discountPct: 20 },
      { externalId: 'b', title: 'High', store: 'Steam', type: 'FREE_GAME', discountPct: 100 }
    ]
    const result = dedupeDeals(deals)
    expect(result[0].title).toBe('High')
    expect(result[1].title).toBe('Low')
  })

  it('handles empty array', () => {
    expect(dedupeDeals([])).toHaveLength(0)
  })

  it('filters out deals without externalId', () => {
    const deals = [
      { externalId: '', title: 'No ID', store: 'Steam', type: 'DISCOUNT' },
      { externalId: 'valid-1', title: 'Valid', store: 'Steam', type: 'DISCOUNT', discountPct: 30 }
    ]
    expect(dedupeDeals(deals)).toHaveLength(1)
    expect(dedupeDeals(deals)[0].title).toBe('Valid')
  })

  it('handles title normalization edge cases', () => {
    const deals = [
      { externalId: 'a', title: "Assassin's Creed", store: 'Steam', type: 'DISCOUNT', discountPct: 50 },
      { externalId: 'b', title: 'assassins creed', store: 'Steam', type: 'DISCOUNT', discountPct: 60 }
    ]
    expect(dedupeDeals(deals)).toHaveLength(1)
  })
})
