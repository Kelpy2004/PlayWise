const request = require('supertest')

const { createApp } = require('../../app')
const { connectPrisma, disconnectPrisma } = require('../../lib/prisma')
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

describe('comments on Postgres', () => {
  it('saves a signed-in comment and counts reactions', async () => {
    const { body } = await request(app)
      .post('/api/auth/register')
      .send({ username: 'commenter', email: 'commenter@playwise.dev', password: 'Str0ng!Pass' })
    const auth = { Authorization: `Bearer ${body.token}` }

    const created = await request(app).post('/api/comments/assassins-creed').set(auth).send({ message: 'great game' })
    const liked = await request(app).post(`/api/comments/${created.body.id}/reactions`).set(auth).send({ reaction: 'LIKE' })
    const listed = await request(app).get('/api/comments/assassins-creed').set(auth)

    expect(created.status).toBe(201)
    expect(created.body.username).toBe('commenter')
    expect(liked.body.likeCount).toBe(1)
    expect(listed.body).toHaveLength(1)
    expect(listed.body[0].userReaction).toBe('LIKE')
  })

  it('stops a guest from posting under a registered name', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'famous', email: 'famous@playwise.dev', password: 'Str0ng!Pass' })

    const res = await request(app).post('/api/comments/assassins-creed').send({ username: 'famous', message: 'hi' })

    expect(res.status).toBe(409)
  })
})
