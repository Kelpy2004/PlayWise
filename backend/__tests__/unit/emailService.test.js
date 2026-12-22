const { env } = require('../../lib/env')
const { canSendEmail, sendEmail } = require('../../utils/emailService')

const originalFetch = globalThis.fetch
const message = { to: 'player@playwise.dev', subject: 'Hello', html: '<p>Hi</p>' }

beforeEach(() => {
  Object.assign(env, { EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'PlayWise <hello@playwise.dev>', BREVO_API_KEY: 'test-key' })
})

afterEach(() => {
  globalThis.fetch = originalFetch
  Object.assign(env, { EMAIL_PROVIDER: 'smtp', EMAIL_FROM: undefined, BREVO_API_KEY: undefined })
})

describe('sending through Brevo', () => {
  it('posts the message over HTTPS', async () => {
    let sent
    globalThis.fetch = async (url, options) => {
      sent = { url, body: JSON.parse(options.body), key: options.headers['api-key'] }
      return Response.json({ messageId: 'm-1' }, { status: 201 })
    }

    const result = await sendEmail(message)

    expect(result).toEqual({ ok: true, status: 'SENT', providerId: 'm-1' })
    expect(sent.url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(sent.key).toBe('test-key')
    expect(sent.body).toMatchObject({
      sender: { name: 'PlayWise', email: 'hello@playwise.dev' },
      to: [{ email: 'player@playwise.dev' }],
      htmlContent: '<p>Hi</p>'
    })
  })

  it('reports the reason when Brevo rejects the message', async () => {
    globalThis.fetch = async () => Response.json({ message: 'sender not verified' }, { status: 400 })

    const result = await sendEmail(message)

    expect(result.status).toBe('FAILED')
    expect(result.error).toContain('sender not verified')
  })

  it('counts as not configured without a key', () => {
    env.BREVO_API_KEY = undefined
    expect(canSendEmail()).toBe(false)
  })
})
