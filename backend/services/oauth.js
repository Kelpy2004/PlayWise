const jwt = require('jsonwebtoken')

const { env } = require('../lib/env')
const { ApiError } = require('../lib/http')
const {
  buildUniqueUsername,
  createUnusablePasswordHash,
  createUser,
  findUserByEmail,
  findUserByProviderAccount,
  isUniqueViolation,
  normalizeEmail,
  resolveNewUserRole,
  updateUser,
  upsertProviderAccount
} = require('./userAccounts')

const OAUTH_PROVIDERS = ['google', 'microsoft', 'apple']
const PLACEHOLDER_EMAIL_DOMAIN = 'oauth.playwise.local'
const CREATE_USER_ATTEMPTS = 5

const PROVIDER_LABELS = {
  google: 'Google',
  microsoft: 'Microsoft',
  apple: 'Apple'
}

const USER_INFO_URLS = {
  google: 'https://openidconnect.googleapis.com/v1/userinfo',
  microsoft: 'https://graph.microsoft.com/oidc/userinfo'
}

const PROVIDER_SETUP_HINTS = {
  google: 'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env',
  microsoft: 'Add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET in backend/.env',
  apple: 'Add APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY in backend/.env'
}

function isSupportedProvider(provider) {
  return OAUTH_PROVIDERS.includes(provider)
}

function isProviderAvailable(provider) {
  if (provider === 'google') return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
  if (provider === 'microsoft') return Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET)
  if (provider === 'apple') {
    return Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY)
  }
  return false
}

function getProviderLabel(provider) {
  return PROVIDER_LABELS[provider] || 'Provider'
}

function listAuthProviders() {
  return [
    { key: 'password', label: 'Email and password', type: 'password', available: true },
    ...OAUTH_PROVIDERS.map((provider) => ({
      key: provider,
      label: getProviderLabel(provider),
      type: 'oauth',
      available: isProviderAvailable(provider),
      hint: isProviderAvailable(provider) ? '' : PROVIDER_SETUP_HINTS[provider]
    }))
  ]
}

function createAppleClientSecret() {
  if (!isProviderAvailable('apple')) {
    throw new ApiError(503, 'Apple sign-in is not configured right now.')
  }

  const issuedAt = Math.floor(Date.now() / 1000)

  return jwt.sign(
    {
      iss: env.APPLE_TEAM_ID,
      aud: 'https://appleid.apple.com',
      sub: env.APPLE_CLIENT_ID,
      iat: issuedAt,
      exp: issuedAt + 60 * 10
    },
    env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    { algorithm: 'ES256', keyid: env.APPLE_KEY_ID }
  )
}

function getProviderConfig(provider, appOrigin) {
  const redirectUri = `${appOrigin}/api/auth/oauth/${provider}/callback`

  if (provider === 'google') {
    return {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri,
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scopes: ['openid', 'email', 'profile']
    }
  }

  if (provider === 'microsoft') {
    const tenant = env.MICROSOFT_TENANT_ID || 'common'
    return {
      clientId: env.MICROSOFT_CLIENT_ID,
      clientSecret: env.MICROSOFT_CLIENT_SECRET,
      redirectUri,
      authorizeUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      scopes: ['openid', 'email', 'profile', 'User.Read']
    }
  }

  if (provider === 'apple') {
    return {
      clientId: env.APPLE_CLIENT_ID,
      clientSecret: createAppleClientSecret(),
      redirectUri,
      authorizeUrl: 'https://appleid.apple.com/auth/authorize',
      tokenUrl: 'https://appleid.apple.com/auth/token',
      scopes: ['name', 'email']
    }
  }

  throw new ApiError(404, 'Unsupported login provider.')
}

function buildAuthorizationUrl(provider, appOrigin, state) {
  const config = getProviderConfig(provider, appOrigin)
  const url = new URL(config.authorizeUrl)

  url.searchParams.set('client_id', config.clientId)
  url.searchParams.set('redirect_uri', config.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', config.scopes.join(' '))
  url.searchParams.set('state', state)

  if (provider === 'google' || provider === 'microsoft') {
    url.searchParams.set('prompt', 'select_account')
  }

  if (provider === 'apple') {
    url.searchParams.set('response_mode', 'form_post')
  }

  return url.toString()
}

async function fetchJson(url, init, failureMessage) {
  const response = await fetch(url, init)
  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new ApiError(502, failureMessage)
  }

  return payload
}

function exchangeCodeForTokens(provider, appOrigin, code) {
  const config = getProviderConfig(provider, appOrigin)

  return fetchJson(
    config.tokenUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: String(code),
        grant_type: 'authorization_code',
        redirect_uri: config.redirectUri
      }).toString()
    },
    `${getProviderLabel(provider)} sign-in could not be completed right now.`
  )
}

function fetchUserInfo(url, accessToken) {
  return fetchJson(
    url,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    'The social profile could not be loaded right now.'
  )
}

// apple's id_token arrives straight from its token endpoint over TLS, so reading claims without verifying is safe here
function decodeIdTokenClaims(idToken) {
  return jwt.decode(String(idToken || '')) || {}
}

function readAppleDisplayName(appleUserField) {
  try {
    const parsed = JSON.parse(appleUserField || '{}')
    return [parsed?.name?.firstName, parsed?.name?.lastName].filter(Boolean).join(' ')
  } catch {
    return ''
  }
}

function emailLocalPart(email) {
  return email ? email.split('@')[0] : ''
}

async function fetchOAuthProfile(provider, tokenPayload, appleUserField) {
  if (provider === 'google') {
    const profile = await fetchUserInfo(USER_INFO_URLS.google, tokenPayload.access_token)
    const email = normalizeEmail(profile.email)

    return {
      provider,
      providerAccountId: String(profile.sub || ''),
      email,
      emailVerified: profile.email_verified === true,
      name: profile.name || profile.given_name || 'Google Player',
      avatarUrl: profile.picture || '',
      usernameHint: emailLocalPart(email) || profile.name
    }
  }

  if (provider === 'microsoft') {
    const profile = await fetchUserInfo(USER_INFO_URLS.microsoft, tokenPayload.access_token)
    const email = normalizeEmail(profile.email || profile.preferred_username)

    return {
      provider,
      providerAccountId: String(profile.sub || ''),
      email,
      // microsoft lets tenants set any address without proving it, so it can never claim an existing account
      emailVerified: false,
      name: profile.name || 'Microsoft Player',
      avatarUrl: '',
      usernameHint: emailLocalPart(email) || profile.name
    }
  }

  if (provider === 'apple') {
    const claims = decodeIdTokenClaims(tokenPayload.id_token)
    const email = normalizeEmail(claims.email)
    const displayName = claims.name || readAppleDisplayName(appleUserField)

    return {
      provider,
      providerAccountId: String(claims.sub || ''),
      email,
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      name: displayName || emailLocalPart(email) || 'Apple Player',
      avatarUrl: '',
      usernameHint: emailLocalPart(email) || displayName
    }
  }

  throw new ApiError(404, 'Unsupported login provider.')
}

function hasDeliverableEmail(user) {
  return Boolean(user?.email && !String(user.email).endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`))
}

async function createOAuthUser(profile, trustedEmail) {
  const email = trustedEmail || `${profile.provider}.${profile.providerAccountId}@${PLACEHOLDER_EMAIL_DOMAIN}`
  const passwordHash = await createUnusablePasswordHash()

  for (let attempt = 0; attempt < CREATE_USER_ATTEMPTS; attempt += 1) {
    try {
      return await createUser({
        username: await buildUniqueUsername(profile.usernameHint || profile.name || profile.provider),
        email,
        passwordHash,
        role: resolveNewUserRole(email),
        verified: Boolean(trustedEmail),
        avatarUrl: profile.avatarUrl
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error

      // a parallel sign-in may have created this email first, otherwise the username was taken and we retry
      const existing = await findUserByEmail(email)
      if (existing) return existing
    }
  }

  throw new ApiError(500, 'The social account could not be created right now.')
}

async function resolveOAuthUser(profile) {
  const linkedUser = await findUserByProviderAccount(profile.provider, profile.providerAccountId)
  if (linkedUser) return linkedUser

  // an unverified email could belong to anyone, so it must never take over an existing account
  const trustedEmail = profile.emailVerified ? profile.email : ''
  const user = (trustedEmail && (await findUserByEmail(trustedEmail))) || (await createOAuthUser(profile, trustedEmail))

  await upsertProviderAccount(user.id, profile)

  const changes = {}
  if (trustedEmail && !user.verified) changes.verified = true
  if (profile.avatarUrl && !user.avatarUrl) changes.avatarUrl = profile.avatarUrl

  return Object.keys(changes).length ? (await updateUser(user.id, changes)) || user : user
}

module.exports = {
  buildAuthorizationUrl,
  exchangeCodeForTokens,
  fetchOAuthProfile,
  getProviderLabel,
  hasDeliverableEmail,
  isProviderAvailable,
  isSupportedProvider,
  listAuthProviders,
  resolveOAuthUser
}
