// tests run against the in-memory demo store unless a test opts into a real database
process.env.DATABASE_URL = ''
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-secret-key-for-vitest'
process.env.LOG_LEVEL = 'silent'

// live store APIs made tests slow and flaky, so any request that slips through fails loudly instead
globalThis.fetch = async (url) => {
  throw new Error(`Network access is disabled in tests: ${url}`)
}
