const { parseEnv } = require('../../lib/env')

describe('parseEnv', () => {
  it('requires JWT_SECRET in production', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/)
  })

  it('rejects a short JWT_SECRET in production', () => {
    expect(() => parseEnv({ NODE_ENV: 'production', JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/)
  })

  it('accepts a long JWT_SECRET in production', () => {
    const secret = 'x'.repeat(32)
    expect(parseEnv({ NODE_ENV: 'production', JWT_SECRET: secret }).JWT_SECRET).toBe(secret)
  })

  it('falls back to a dev secret outside production', () => {
    expect(parseEnv({ NODE_ENV: 'development' }).JWT_SECRET).toBeTruthy()
  })

  it('reads SMTP_SECURE=false as false', () => {
    expect(parseEnv({ SMTP_SECURE: 'false' }).SMTP_SECURE).toBe(false)
    expect(parseEnv({ SMTP_SECURE: 'true' }).SMTP_SECURE).toBe(true)
  })
})
