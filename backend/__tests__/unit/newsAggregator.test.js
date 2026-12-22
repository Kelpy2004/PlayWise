const { fetchNvidiaNews, fetchSteamNews, newestUnique } = require('../../utils/newsAggregator')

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

describe('fetchSteamNews', () => {
  it('skips Russian stories and still fills the list', async () => {
    const titles = ['Для Elden Ring вышел мод', 'Patch 1.12', 'Xbox добавила Elden Ring', 'Free weekend', 'Vote in the Steam Awards', 'Older story']
    const newsitems = titles.map((title, i) => ({ gid: String(i), title, contents: 'Some text', date: 1797000000 - i }))
    globalThis.fetch = async (url) => Response.json({ appnews: { newsitems: newsitems.slice(0, Number(new URL(url).searchParams.get('count'))) } })

    expect((await fetchSteamNews(['1245620'])).map((item) => item.title)).toEqual(['Patch 1.12', 'Free weekend', 'Vote in the Steam Awards'])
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
