const { newestUnique } = require('../../utils/newsAggregator')

describe('newestUnique', () => {
  it('keeps only the newest story when a source repeats a title', () => {
    const items = [
      { id: 'a', source: 'Steam', title: 'Update Released', publishedAt: '2026-12-01T00:00:00Z' },
      { id: 'b', source: 'Steam', title: 'Update released ', publishedAt: '2026-12-03T00:00:00Z' },
      { id: 'c', source: 'Xbox', title: 'Update Released', publishedAt: '2026-12-02T00:00:00Z' },
      { id: 'b', source: 'Steam', title: 'Same id, new title', publishedAt: '2026-11-01T00:00:00Z' }
    ]

    expect(newestUnique(items).map((item) => item.id)).toEqual(['b', 'c'])
  })
})
