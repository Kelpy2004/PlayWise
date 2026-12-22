const { fetchNvidiaNews, newestUnique } = require('../../utils/newsAggregator')

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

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

describe('fetchNvidiaNews', () => {
  it('reads the gaming feed, because the main one is mostly about AI', async () => {
    const feed = (title) => `<rss><channel><item>
      <title>${title}</title>
      <link>https://blogs.nvidia.com/blog/post/</link>
      <pubDate>Thu, 26 Nov 2026 14:00:00 +0000</pubDate>
      <description>Six titles join the cloud this week.</description>
    </item></channel></rss>`
    globalThis.fetch = async (url) => new Response(feed(String(url).includes('/category/gaming/') ? 'Come for the Games' : 'Quantum timelines'))

    expect((await fetchNvidiaNews()).map((item) => item.title)).toEqual(['Come for the Games'])
  })
})
