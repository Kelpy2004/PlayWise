const { findMentionedGame, guessGameSlug, summarizeDeals, summarizeTournaments, toPlainText } = require('../../utils/assistantContext')

const games = [
  { slug: 'elden-ring', title: 'Elden Ring' },
  { slug: 'elden-ring-nightreign', title: 'Elden Ring Nightreign' },
  { slug: 'baldurs-gate-3', title: "Baldur's Gate 3" },
  { slug: 'it', title: 'It' },
  { slug: 'live', title: 'Live' }
]

describe('findMentionedGame', () => {
  it('finds the game named in the question', () => {
    expect(findMentionedGame(games, 'cheapest elden ring?').slug).toBe('elden-ring')
    expect(findMentionedGame(games, 'is baldurs gate 3 on sale').slug).toBe('baldurs-gate-3')
  })

  it('reads "live" as a live event, not the game with that name', () => {
    expect(findMentionedGame(games, 'is there a live tournament')).toBeNull()
  })

  it('prefers the most specific title', () => {
    expect(findMentionedGame(games, 'price of Elden Ring Nightreign').slug).toBe('elden-ring-nightreign')
  })

  it('does not match short titles or parts of words', () => {
    expect(findMentionedGame(games, 'is it worth buying a golden ringtone')).toBeNull()
  })
})

describe('guessGameSlug', () => {
  it('pulls the game out of a price question', () => {
    expect(guessGameSlug('Cheapest Elden Ring?')).toBe('elden-ring')
    expect(guessGameSlug('what is the price of hollow knight right now')).toBe('hollow-knight')
  })

  it('returns nothing when no game is named', () => {
    expect(guessGameSlug('what is the cheapest deal right now?')).toBeNull()
    expect(guessGameSlug('any tournaments live?')).toBeNull()
  })
})

describe('toPlainText', () => {
  it('drops the markdown the chat box cannot show', () => {
    expect(toPlainText('**Hades** is cheap:\n*   **Steam** for $5\n### Verdict\nBuy it, 5 * 2 = 10')).toBe(
      'Hades is cheap:\n- Steam for $5\nVerdict\nBuy it, 5 * 2 = 10'
    )
  })
})

describe('summarizeTournaments', () => {
  it('puts events for the game in question first', () => {
    const others = Array.from({ length: 20 }, (_, i) => ({ title: `other ${i}`, gameSlug: 'dota-2' }))
    const summary = summarizeTournaments([...others, { title: 'the one', gameSlug: 'valorant' }], 'valorant')

    expect(summary).toHaveLength(15)
    expect(summary[0].title).toBe('the one')
  })
})

describe('summarizeDeals', () => {
  it('splits free games from discounts', () => {
    const summary = summarizeDeals([
      { type: 'FREE_GAME', title: 'Free One', store: 'Epic Games Store', dealPrice: 0, endsAt: '2026-12-25' },
      { type: 'DISCOUNT', title: 'Half Off', store: 'Steam', dealPrice: 5, originalPrice: 10, discountPct: 50, currency: 'USD' }
    ])

    expect(summary.freeGames).toEqual([{ title: 'Free One', store: 'Epic Games Store', endsAt: '2026-12-25' }])
    expect(summary.topDiscounts).toEqual([
      { title: 'Half Off', store: 'Steam', price: 5, originalPrice: 10, discountPct: 50, currency: 'USD' }
    ])
  })
})
