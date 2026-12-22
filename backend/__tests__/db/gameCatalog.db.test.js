const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { loadGames } = require('../../utils/gameCatalog')
const { resetDatabase } = require('./helpers')

beforeAll(connectPrisma)
afterAll(disconnectPrisma)
beforeEach(resetDatabase)

it('loads every game, with the popular ones ahead of the ones without a score', async () => {
  await getPrisma().game.createMany({
    data: [
      ...Array.from({ length: 5001 }, (_, i) => ({ slug: `unscored-${i}`, title: `Unscored ${i}` })),
      { slug: 'well-known', title: 'Well Known', popularityScore: 90 }
    ]
  })

  const slugs = (await loadGames()).map((game) => game.slug)

  expect(slugs).toContain('well-known')
  expect(slugs.filter((slug) => slug.startsWith('unscored-'))).toHaveLength(5001)
  expect(slugs.indexOf('well-known')).toBeLessThan(slugs.indexOf('unscored-0'))
})
