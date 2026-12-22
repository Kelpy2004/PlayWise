const request = require('supertest')

const { createApp } = require('../../app')
const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { resetDatabase } = require('./helpers')

let app

beforeAll(async () => {
  await connectPrisma()
  app = createApp()
})

afterAll(async () => {
  await disconnectPrisma()
})

beforeEach(async () => {
  await resetDatabase()
})

async function register(username) {
  const { body } = await request(app)
    .post('/api/auth/register')
    .send({ username, email: `${username}@playwise.dev`, password: 'Str0ng!Pass' })
  return { id: body.user.id, auth: { Authorization: `Bearer ${body.token}` } }
}

async function fillAccount({ id, auth }, othersCommentId) {
  await request(app).post('/api/users/me/favorites').set(auth).send({ gameSlug: 'dishonored' })
  await request(app).post('/api/games/dishonored/reactions').set(auth).send({ reaction: 'LIKE' })
  await request(app).post('/api/comments/dishonored').set(auth).send({ message: 'my own comment' })
  await request(app).post(`/api/comments/${othersCommentId}/reactions`).set(auth).send({ reaction: 'LIKE' })
  await request(app).post('/api/users/me/price-alerts').set(auth).send({ gameSlug: 'dishonored' })
  await request(app).post('/api/users/me/tournament-subscriptions').set(auth).send({ scope: 'ALL' })
  await request(app).post('/api/users/me/newsletter/subscribe').set(auth).send({})
  await request(app).post('/api/deals/subscribe').set(auth).send({})
  await getPrisma().gameView.create({ data: { userId: id, gameSlug: 'dishonored' } })
  await getPrisma().telemetryEvent.create({ data: { userId: id, category: 'page', action: 'view' } })
}

const OWNED_TABLES = [
  'comment', 'favoriteGame', 'gameReaction', 'commentReaction', 'gameView', 'telemetryEvent',
  'priceAlert', 'tournamentSubscription', 'dealSubscription', 'newsletterSubscriber'
]

function countRows(where) {
  return Promise.all(OWNED_TABLES.map((table) => getPrisma()[table].count({ where })))
}

describe('account page on Postgres', () => {
  it('lists the wishlist and alerts with game titles', async () => {
    const other = await register('other')
    const comment = await request(app).post('/api/comments/dishonored').set(other.auth).send({ message: 'hello' })
    const fan = await register('fan')
    await fillAccount(fan, comment.body.id)

    const { status, body } = await request(app).get('/api/users/me/overview').set(fan.auth)

    expect(status).toBe(200)
    expect(body.wishlist).toEqual([expect.objectContaining({ slug: 'dishonored', title: 'Dishonored' })])
    expect(body.priceAlerts).toEqual([{ id: expect.any(String), gameSlug: 'dishonored', title: 'Dishonored' }])
    expect(body.tournamentAlerts).toEqual([{ id: expect.any(String), gameSlug: null, title: null }])
    expect(body.dealAlerts).toBe(true)
  })

  it('exports what is stored about the account, without the password', async () => {
    const other = await register('other')
    const comment = await request(app).post('/api/comments/dishonored').set(other.auth).send({ message: 'hello' })
    const fan = await register('fan')
    await fillAccount(fan, comment.body.id)

    const { status, body, text } = await request(app).get('/api/users/me/export').set(fan.auth)

    expect(status).toBe(200)
    expect(body.account).toMatchObject({ username: 'fan', email: 'fan@playwise.dev' })
    expect(body.comments).toEqual([expect.objectContaining({ message: 'my own comment' })])
    expect(body.favoriteGames).toHaveLength(1)
    expect(body.telemetryEvents).toHaveLength(1)
    expect(text).not.toMatch(/passwordHash|tokenHash|other/)
  })

  it('deletes the account with everything tied to it and leaves other people alone', async () => {
    const other = await register('other')
    const comment = await request(app).post('/api/comments/dishonored').set(other.auth).send({ message: 'hello' })
    const fan = await register('fan')
    await fillAccount(fan, comment.body.id)
    expect(await countRows({ userId: fan.id })).toEqual(OWNED_TABLES.map(() => 1))

    const res = await request(app).delete('/api/users/me').set(fan.auth).send({ username: 'fan' })

    expect(res.status).toBe(200)
    expect(await getPrisma().user.findMany({ select: { username: true } })).toEqual([{ username: 'other' }])
    expect(await getPrisma().comment.findMany({ select: { username: true, likeCount: true } })).toEqual([{ username: 'other', likeCount: 0 }])
    for (const table of OWNED_TABLES.filter((name) => name !== 'comment')) {
      expect(await getPrisma()[table].count(), table).toBe(0)
    }
    expect((await request(app).get('/api/auth/session').set(fan.auth)).status).toBe(401)
    expect((await request(app).get('/api/auth/session').set(other.auth)).status).toBe(200)
  })

  it('deletes nothing when the typed username is wrong', async () => {
    const fan = await register('fan')

    const res = await request(app).delete('/api/users/me').set(fan.auth).send({ username: 'someone' })

    expect(res.status).toBe(400)
    expect(await getPrisma().user.count()).toBe(1)
  })
})
