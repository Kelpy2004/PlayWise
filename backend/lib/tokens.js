const { createHash } = require('crypto')
const jwt = require('jsonwebtoken')

const { env } = require('./env')

// each token type gets its own audience so one can never be replayed as another
const AUDIENCE = {
  session: 'playwise:session',
  passwordReset: 'playwise:password-reset',
  oauthState: 'playwise:oauth-state',
  unsubscribe: 'playwise:unsubscribe'
}

const PASSWORD_RESET_TTL = '1h'
const OAUTH_STATE_TTL = '10m'
// people open old emails, and the worst a leaked link can do is stop some alerts
const UNSUBSCRIBE_TTL = '1y'

function sign(payload, audience, expiresIn) {
  return jwt.sign(payload, env.JWT_SECRET, { audience, expiresIn })
}

function verify(token, audience) {
  return jwt.verify(String(token || ''), env.JWT_SECRET, { audience })
}

// changes whenever the password changes, which is what makes a reset link single-use
function passwordFingerprint(passwordHash) {
  return createHash('sha256').update(String(passwordHash || '')).digest('hex').slice(0, 16)
}

function signSessionToken(user) {
  return sign(
    {
      id: String(user.id),
      role: String(user.role || 'USER').toLowerCase(),
      username: user.username,
      email: user.email
    },
    AUDIENCE.session,
    env.JWT_EXPIRES
  )
}

function verifySessionToken(token) {
  return verify(token, AUDIENCE.session)
}

function signPasswordResetToken(user) {
  return sign(
    { sub: String(user.id), pwd: passwordFingerprint(user.passwordHash) },
    AUDIENCE.passwordReset,
    PASSWORD_RESET_TTL
  )
}

function verifyPasswordResetToken(token) {
  try {
    const payload = verify(token, AUDIENCE.passwordReset)
    if (!payload.sub || !payload.pwd) return null
    return { userId: payload.sub, fingerprint: payload.pwd }
  } catch {
    return null
  }
}

function signOAuthState(provider, returnTo) {
  return sign({ provider, returnTo }, AUDIENCE.oauthState, OAUTH_STATE_TTL)
}

function verifyOAuthState(token) {
  try {
    return verify(token, AUDIENCE.oauthState)
  } catch {
    return null
  }
}

function signUnsubscribeToken(email, alerts) {
  return sign({ email, alerts }, AUDIENCE.unsubscribe, UNSUBSCRIBE_TTL)
}

function verifyUnsubscribeToken(token) {
  try {
    const { email, alerts } = verify(token, AUDIENCE.unsubscribe)
    return { email, alerts }
  } catch {
    return null
  }
}

module.exports = {
  passwordFingerprint,
  signOAuthState,
  signPasswordResetToken,
  signSessionToken,
  signUnsubscribeToken,
  verifyOAuthState,
  verifyPasswordResetToken,
  verifySessionToken,
  verifyUnsubscribeToken
}
