const express = require('express')
const { z } = require('zod')

const { env } = require('../lib/env')
const { ApiError, asyncHandler } = require('../lib/http')
const { logger } = require('../lib/logger')
const {
  passwordFingerprint,
  signOAuthState,
  signPasswordResetToken,
  signSessionToken,
  verifyOAuthState,
  verifyPasswordResetToken
} = require('../lib/tokens')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { verifyEmailToken } = require('../services/emailVerification')
const {
  buildAuthorizationUrl,
  exchangeCodeForTokens,
  fetchOAuthProfile,
  getProviderLabel,
  hasDeliverableEmail,
  isProviderAvailable,
  isSupportedProvider,
  listAuthProviders,
  resolveOAuthUser
} = require('../services/oauth')
const {
  createUser,
  findUserByEmail,
  findUserById,
  findUserByUsername,
  findUserByUsernameOrEmail,
  hashPassword,
  isConfiguredAdminEmail,
  isUniqueViolation,
  normalizeEmail,
  normalizeUsername,
  replacePasswordHash,
  resolveNewUserRole,
  updateUser,
  verifyPassword
} = require('../services/userAccounts')
const { sendPasswordResetEmail, sendSignInNoticeEmail, sendWelcomeEmail } = require('../utils/authEmailService')

const router = express.Router()

const USERNAME_RULE_MESSAGE =
  'Username must be 3 to 24 characters and use only letters, numbers, underscores, or periods.'
const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character.'
const DUPLICATE_USER_MESSAGE = 'A user with that username or email already exists.'
const INVALID_RESET_LINK_MESSAGE = 'This password reset link is invalid or has expired. Please request a new one.'
// hash of a random string nobody knows, compared against when the user doesn't exist so
// both failure paths take the same time and response timing can't reveal which usernames exist
const TIMING_SAFE_HASH = '$2b$12$GOKQ1w1mEeJ/FbyAAY47e.ydW.KWE9zby6N558YEP7UxspH2ewVey'

const usernameSchema = z
  .string()
  .trim()
  .min(3, USERNAME_RULE_MESSAGE)
  .max(24, USERNAME_RULE_MESSAGE)
  .regex(/^[A-Za-z0-9._]+$/, USERNAME_RULE_MESSAGE)

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine((value) => /[A-Z]/.test(value), PASSWORD_RULE_MESSAGE)
  .refine((value) => /[a-z]/.test(value), PASSWORD_RULE_MESSAGE)
  .refine((value) => /[0-9]/.test(value), PASSWORD_RULE_MESSAGE)
  .refine((value) => /[^A-Za-z0-9]/.test(value), PASSWORD_RULE_MESSAGE)

const registerSchema = z.object({
  username: usernameSchema,
  email: z.string().trim().email(),
  password: passwordSchema,
  adminSetupCode: z.string().trim().optional().default('')
})

const loginSchema = z.object({
  usernameOrEmail: z.string().trim().min(1),
  password: z.string().min(1)
})

const availabilityQuerySchema = z.object({
  username: z.string().trim().optional(),
  email: z.string().trim().optional()
})

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.')
})

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required.'),
  password: passwordSchema
})

const EMAIL_VERIFICATION_RESULTS = {
  invalid: { message: 'That verification link is invalid or has already been used.', tone: 'danger' },
  used: { message: 'That verification link has already been used. You can sign in now.', tone: 'success' },
  expired: { message: 'That verification link has expired. Try logging in again to receive a fresh one.', tone: 'danger' },
  verified: { message: 'Email verified. You can now log in to PlayWise.', tone: 'success' }
}

function serializeUser(user) {
  return {
    id: String(user.id),
    username: user.username,
    email: user.email,
    role: String(user.role || 'USER').toLowerCase()
  }
}

function buildAppOrigin(req) {
  return env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`
}

// only same-site paths, so the login page can never bounce someone to another domain
function sanitizeReturnTo(returnTo) {
  const candidate = String(returnTo || '').trim()
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return '/'
  return candidate
}

// values go in the hash so tokens never reach server logs or the Referer header
function buildFrontendAuthRedirect(req, params) {
  const target = new URL('/login', buildAppOrigin(req))
  const entries = Object.entries(params).filter(([, value]) => value != null && value !== '')
  target.hash = new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString()
  return target.toString()
}

function sendInBackground(task, description) {
  task.catch((error) => logger.warn({ error: error.message }, `${description} could not be sent`))
}

router.get('/providers', (_req, res) => {
  res.json({ providers: listAuthProviders() })
})

router.get(
  '/availability',
  asyncHandler(async (req, res) => {
    const { username, email } = availabilityQuerySchema.parse(req.query)
    const response = {}

    if (username) {
      const taken = Boolean(await findUserByUsername(username))
      response.username = {
        available: !taken,
        message: taken ? 'That username is already taken.' : 'Username is available.'
      }
    }

    if (email) {
      const taken = Boolean(await findUserByEmail(email))
      response.email = {
        available: !taken,
        message: taken ? 'That email is already registered.' : 'Email is available.'
      }
    }

    res.json(response)
  })
)

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { password, adminSetupCode } = req.validatedBody
    const username = normalizeUsername(req.validatedBody.username)
    const email = normalizeEmail(req.validatedBody.email)

    if ((await findUserByUsername(username)) || (await findUserByEmail(email))) {
      throw new ApiError(409, DUPLICATE_USER_MESSAGE)
    }

    let user
    try {
      user = await createUser({
        username,
        email,
        passwordHash: await hashPassword(password),
        role: resolveNewUserRole(email, adminSetupCode),
        verified: true
      })
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiError(409, DUPLICATE_USER_MESSAGE)
      throw error
    }

    sendInBackground(sendWelcomeEmail({ req, email: user.email, username: user.username }), 'Welcome email')

    res.status(201).json({
      token: signSessionToken(user),
      user: serializeUser(user),
      message: 'Account created successfully.'
    })
  })
)

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { usernameOrEmail, password } = req.validatedBody
    let user = await findUserByUsernameOrEmail(usernameOrEmail)

    const passwordMatches = await verifyPassword(password, user?.passwordHash || TIMING_SAFE_HASH)
    if (!user || !passwordMatches) {
      throw new ApiError(401, 'Invalid credentials.')
    }

    // lets an address added to ADMIN_EMAILS after sign-up pick up admin on its next login
    if (user.role !== 'ADMIN' && isConfiguredAdminEmail(user.email)) {
      user = (await updateUser(user.id, { role: 'ADMIN' })) || user
    }

    res.json({ token: signSessionToken(user), user: serializeUser(user) })
  })
)

router.get('/oauth/:provider/start', (req, res) => {
  const provider = String(req.params.provider).toLowerCase()
  const returnTo = sanitizeReturnTo(req.query.returnTo)

  if (!isSupportedProvider(provider)) {
    throw new ApiError(404, 'Unsupported login provider.')
  }

  if (!isProviderAvailable(provider)) {
    res.redirect(
      buildFrontendAuthRedirect(req, { oauthError: `${getProviderLabel(provider)} sign-in is not configured yet.`, returnTo })
    )
    return
  }

  res.redirect(buildAuthorizationUrl(provider, buildAppOrigin(req), signOAuthState(provider, returnTo)))
})

// apple posts the callback as a form, the others redirect with a query string
router.all(
  '/oauth/:provider/callback',
  asyncHandler(async (req, res) => {
    const provider = String(req.params.provider).toLowerCase()
    const params = { ...req.query, ...req.body }

    if (!isSupportedProvider(provider)) {
      throw new ApiError(404, 'Unsupported login provider.')
    }

    if (params.error) {
      res.redirect(
        buildFrontendAuthRedirect(req, {
          oauthError: params.error_description || `${getProviderLabel(provider)} sign-in was cancelled.`,
          returnTo: sanitizeReturnTo(params.returnTo)
        })
      )
      return
    }

    const state = verifyOAuthState(params.state)
    if (!state || state.provider !== provider) {
      throw new ApiError(400, 'The social login request could not be verified. Please try again.')
    }

    if (!params.code) {
      res.redirect(
        buildFrontendAuthRedirect(req, {
          oauthError: `${getProviderLabel(provider)} did not return an authorization code.`,
          returnTo: state.returnTo
        })
      )
      return
    }

    const tokenPayload = await exchangeCodeForTokens(provider, buildAppOrigin(req), params.code)
    const profile = await fetchOAuthProfile(provider, tokenPayload, params.user)
    const user = await resolveOAuthUser(profile)

    if (hasDeliverableEmail(user)) {
      sendInBackground(
        sendSignInNoticeEmail({ req, email: user.email, username: user.username, providerLabel: getProviderLabel(provider) }),
        'Sign-in notice'
      )
    }

    res.redirect(buildFrontendAuthRedirect(req, { token: signSessionToken(user), provider, returnTo: state.returnTo }))
  })
)

// accounts are active on sign-up now, this only honours verification links sent by older versions
router.get(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const { status, user } = await verifyEmailToken(String(req.query.token || '').trim())

    if (status === 'verified' && hasDeliverableEmail(user)) {
      sendInBackground(sendWelcomeEmail({ req, email: user.email, username: user.username }), 'Welcome email')
    }

    res.redirect(buildFrontendAuthRedirect(req, EMAIL_VERIFICATION_RESULTS[status]))
  })
)

router.get(
  '/session',
  requireAuth,
  asyncHandler(async (req, res) => {
    // a token outlives a deleted account
    const user = await findUserById(req.user.id)
    if (!user) throw new ApiError(401, 'This account no longer exists.')
    res.json({ user: serializeUser(user) })
  })
)

router.post(
  '/forgot-password',
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const user = await findUserByEmail(req.validatedBody.email)

    if (user && hasDeliverableEmail(user)) {
      sendInBackground(
        sendPasswordResetEmail({ req, email: user.email, username: user.username, token: signPasswordResetToken(user) }),
        'Password reset email'
      )
    }

    // same answer and timing either way so the endpoint cannot be used to find out who has an account
    res.json({ ok: true, message: 'If an account with that email exists, a password reset link has been sent.' })
  })
)

router.post(
  '/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.validatedBody
    const decoded = verifyPasswordResetToken(token)
    const user = decoded ? await findUserById(decoded.userId) : null

    if (!user || passwordFingerprint(user.passwordHash) !== decoded.fingerprint) {
      throw new ApiError(400, INVALID_RESET_LINK_MESSAGE)
    }

    const replaced = await replacePasswordHash(user.id, user.passwordHash, await hashPassword(password))
    if (!replaced) {
      throw new ApiError(400, INVALID_RESET_LINK_MESSAGE)
    }

    res.json({ ok: true, message: 'Your password has been reset. You can now log in with your new password.' })
  })
)

module.exports = router
