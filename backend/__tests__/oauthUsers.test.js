const { resolveOAuthUser } = require('../services/oauth')
const { createUser } = require('../services/userAccounts')
const { resetRuntimeStoreForTests } = require('../utils/runtimeStore')

function providerProfile(overrides) {
  return {
    provider: 'microsoft',
    providerAccountId: 'provider-account-1',
    email: 'owner@playwise.dev',
    emailVerified: false,
    name: 'Owner',
    avatarUrl: '',
    usernameHint: 'owner',
    ...overrides
  }
}

let existingUser

beforeEach(async () => {
  resetRuntimeStoreForTests()
  existingUser = await createUser({
    username: 'owner',
    email: 'owner@playwise.dev',
    passwordHash: 'hash',
    role: 'USER',
    verified: true
  })
})

describe('resolveOAuthUser', () => {
  it('does not link an unverified provider email to an existing account', async () => {
    const user = await resolveOAuthUser(providerProfile({ emailVerified: false }))

    expect(user.id).not.toBe(existingUser.id)
    expect(user.email).not.toBe(existingUser.email)
  })

  it('links a verified provider email to the existing account', async () => {
    const user = await resolveOAuthUser(providerProfile({ provider: 'google', emailVerified: true }))

    expect(user.id).toBe(existingUser.id)
  })

  it('creates a verified account for a new verified email', async () => {
    const user = await resolveOAuthUser(
      providerProfile({ provider: 'google', email: 'newcomer@playwise.dev', emailVerified: true, usernameHint: 'newcomer' })
    )

    expect(user.id).not.toBe(existingUser.id)
    expect(user.email).toBe('newcomer@playwise.dev')
    expect(user.verified).toBe(true)
  })
})
