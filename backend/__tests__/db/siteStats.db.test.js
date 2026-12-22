const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { getSiteStats, refreshSiteStats } = require('../../utils/siteStats')
const { resetDatabase } = require('./helpers')

beforeAll(connectPrisma)
afterAll(disconnectPrisma)
beforeEach(resetDatabase)

it('counts every game in the database, past the 3000 the catalog keeps in memory', async () => {
  await getPrisma().game.createMany({
    data: Array.from({ length: 3200 }, (_, i) => ({ slug: `game-${i}`, title: `Game ${i}` }))
  })

  await refreshSiteStats()

  expect(getSiteStats().gameCount).toBe(3200)
})
