const { env } = require('../../lib/env')
const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { loadTournaments, syncProviderTournaments } = require('../../utils/tournamentCatalog')
const { runTournamentNotificationCycle } = require('../../utils/tournamentNotificationJob')
const { resetDatabase } = require('./helpers')

const HOUR = 60 * 60 * 1000
const hoursFromNow = (hours) => new Date(Date.now() + hours * HOUR)
const originalFetch = globalThis.fetch

function tournament(slug, startsIn, endsIn) {
  return {
    slug,
    title: slug,
    gameSlug: 'valorant',
    startsAt: hoursFromNow(startsIn),
    endsAt: endsIn === null ? null : hoursFromNow(endsIn)
  }
}

beforeAll(connectPrisma)
afterAll(disconnectPrisma)
beforeEach(resetDatabase)

describe('loadTournaments', () => {
  it('returns live events first, then the soonest, and drops finished ones', async () => {
    await getPrisma().tournament.createMany({
      data: [
        tournament('next-month', 700, 720),
        tournament('tomorrow', 24, 30),
        tournament('live', -2, 3),
        tournament('finished', -10, -5),
        tournament('never-closed', -500, null)
      ]
    })

    const all = await loadTournaments()
    const firstTwo = await loadTournaments({ limit: 2 })

    expect(all.map((entry) => entry.slug)).toEqual(['live', 'tomorrow', 'next-month'])
    expect(all[0].status).toBe('LIVE_NOW')
    expect(firstTwo.map((entry) => entry.slug)).toEqual(['live', 'tomorrow'])
  })

  it('puts the match that just started ahead of a league running for weeks', async () => {
    await getPrisma().tournament.createMany({
      data: [tournament('season-league', -600, 600), tournament('tonight', -1, 3), tournament('tomorrow', 24, 30)]
    })

    expect((await loadTournaments()).map((entry) => entry.slug)).toEqual(['tonight', 'season-league', 'tomorrow'])
    expect((await loadTournaments({ limit: 1 }))[0].slug).toBe('tonight')
  })

  it('leaves out placeholder events that stay open for months', async () => {
    await getPrisma().tournament.createMany({
      data: [tournament('open-all-year', -3000, 3000), tournament('nearly-over', -3000, 5), tournament('tonight', -1, 3)]
    })

    expect((await loadTournaments()).map((entry) => entry.slug)).toEqual(['tonight'])
  })

  it('includes the cover of the game when the catalogue has one', async () => {
    await getPrisma().game.create({ data: { slug: 'valorant', title: 'Valorant', image: 'https://example.com/valorant.jpg', payload: {} } })
    await getPrisma().tournament.createMany({ data: [tournament('known-game', -1, 3), { ...tournament('unknown-game', 1, 3), gameSlug: 'kog' }] })

    const images = Object.fromEntries((await loadTournaments()).map((entry) => [entry.slug, entry.gameImage]))

    expect(images).toEqual({ 'known-game': 'https://example.com/valorant.jpg', 'unknown-game': null })
  })

  it('saves the good events when one has a date the database rejects', async () => {
    const good = { ...tournament('good', 5, 6), status: 'UPCOMING' }
    const broken = { ...good, slug: 'broken', startsAt: '+058236-01-17T00:00:00.000Z' }

    await syncProviderTournaments(getPrisma(), [broken, good])

    expect((await loadTournaments()).map((entry) => entry.slug)).toEqual(['good'])
  })
})

describe('tournament emails', () => {
  let emails

  function answerWith(status) {
    globalThis.fetch = async (_url, options) => {
      emails.push(JSON.parse(options.body))
      return Response.json({ messageId: 'm', message: 'nope' }, { status })
    }
  }

  beforeEach(async () => {
    emails = []
    Object.assign(env, { EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'hello@playwise.dev', BREVO_API_KEY: 'test-key' })
    await getPrisma().tournament.createMany({
      data: [tournament('live-one', -1, 3), tournament('live-two', -1, 3), tournament('soon', 0.2, 3), tournament('later', 48, 50)]
    })
    await getPrisma().tournamentSubscription.create({ data: { email: 'fan@playwise.dev', scope: 'ALL' } })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    Object.assign(env, { EMAIL_PROVIDER: 'smtp', EMAIL_FROM: undefined, BREVO_API_KEY: undefined })
  })

  it('puts every event into one email and never repeats it', async () => {
    answerWith(201)

    await runTournamentNotificationCycle()
    await runTournamentNotificationCycle()

    expect(emails).toHaveLength(1)
    expect(emails[0].htmlContent).toContain('live-one')
    expect(emails[0].htmlContent).toContain('live-two')
    expect(emails[0].htmlContent).toContain('soon')
    expect(emails[0].htmlContent).not.toContain('later')
    expect(await getPrisma().notificationDelivery.count({ where: { status: 'SENT' } })).toBe(3)
  })

  it('waits before trying again when the mail server is down', async () => {
    answerWith(500)

    for (let i = 0; i < 5; i++) await runTournamentNotificationCycle()

    expect(emails).toHaveLength(1)
    expect(await getPrisma().notificationDelivery.count({ where: { status: 'FAILED' } })).toBe(1)
  })
})
