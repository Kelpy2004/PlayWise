const { epicStoreUrl } = require('../../utils/epicStore')

describe('epicStoreUrl', () => {
  it('links to the page of a game', () => {
    expect(epicStoreUrl({ productSlug: 'dungeon-clawler-e9f16f', urlSlug: 'holidaysale-mysterygame7-2026' })).toBe('https://store.epicgames.com/en-US/p/dungeon-clawler-e9f16f')
    expect(epicStoreUrl({ productSlug: 'alan-wake-2/home' })).toBe('https://store.epicgames.com/en-US/p/alan-wake-2')
    expect(epicStoreUrl({ productSlug: null, urlSlug: 'control' })).toBe('https://store.epicgames.com/en-US/p/control')
    expect(epicStoreUrl({ catalogNs: { mappings: [{ pageSlug: 'hades' }] } })).toBe('https://store.epicgames.com/en-US/p/hades')
  })

  it('links to the free games page when a mystery game has no page yet', () => {
    expect(epicStoreUrl({ productSlug: '[]', urlSlug: 'holidaysale-mysterygame8-2026' })).toBe('https://store.epicgames.com/en-US/free-games')
    expect(epicStoreUrl({})).toBe('https://store.epicgames.com/en-US/free-games')
  })
})