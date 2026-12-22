const { randomBytes, randomUUID } = require('crypto')
const bcrypt = require('bcryptjs')

const { env } = require('../lib/env')
const { hasPostgresUrl, query } = require('../lib/postgres')
const {
  addDemoUser,
  findDemoUserByUsernameOrEmail,
  getDemoUsers,
  nextDemoUserId,
  updateDemoUser
} = require('../utils/runtimeStore')

const BCRYPT_ROUNDS = 12
const USERNAME_MAX_LENGTH = 24
const POSTGRES_UNIQUE_VIOLATION = '23505'

const USER_COLUMNS = `
  id,
  username,
  email,
  "passwordHash" as "passwordHash",
  role,
  verified,
  "avatarUrl" as "avatarUrl"
`

// without DATABASE_URL every call falls back to the in-memory demo store
function usesDatabase() {
  return hasPostgresUrl()
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function normalizeUsername(username) {
  return String(username || '').trim()
}

function isUniqueViolation(error) {
  return Boolean(error && error.code === POSTGRES_UNIQUE_VIOLATION)
}

function mapUserRow(row) {
  if (!row) return null

  return {
    id: String(row.id),
    username: row.username,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role,
    verified: Boolean(row.verified),
    avatarUrl: row.avatarUrl || ''
  }
}

async function findOne(sql, params) {
  const result = await query(sql, params)
  return mapUserRow(result.rows[0])
}

function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash)
}

// social accounts never use this password, it only fills the required column
function createUnusablePasswordHash() {
  return hashPassword(randomBytes(24).toString('hex'))
}

function getConfiguredAdminEmails() {
  return String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
}

function isConfiguredAdminEmail(email) {
  return getConfiguredAdminEmails().includes(normalizeEmail(email))
}

// admin comes only from explicit config, never from being the first account on an empty database
function resolveNewUserRole(email, adminSetupCode = '') {
  if (isConfiguredAdminEmail(email)) return 'ADMIN'
  if (env.ADMIN_SETUP_CODE && adminSetupCode === env.ADMIN_SETUP_CODE) return 'ADMIN'
  return 'USER'
}

async function createUser(user) {
  if (!usesDatabase()) {
    return addDemoUser({
      id: nextDemoUserId(),
      username: user.username,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      verified: Boolean(user.verified),
      avatarUrl: user.avatarUrl || ''
    })
  }

  const now = new Date()
  return findOne(
    `
      insert into "User" (id, username, email, "passwordHash", role, verified, "avatarUrl", "createdAt", "updatedAt")
      values ($1, $2, $3, $4, $5, $6, $7, $8, $8)
      returning ${USER_COLUMNS}
    `,
    [randomUUID(), user.username, user.email, user.passwordHash, user.role, Boolean(user.verified), user.avatarUrl || '', now]
  )
}

async function findUserById(userId) {
  if (!usesDatabase()) {
    return getDemoUsers().find((user) => String(user.id) === String(userId)) || null
  }

  return findOne(`select ${USER_COLUMNS} from "User" where id = $1 limit 1`, [String(userId)])
}

async function findUserByUsername(username) {
  const needle = normalizeUsername(username).toLowerCase()
  if (!needle) return null

  if (!usesDatabase()) {
    return getDemoUsers().find((user) => String(user.username || '').toLowerCase() === needle) || null
  }

  return findOne(`select ${USER_COLUMNS} from "User" where lower(username) = $1 limit 1`, [needle])
}

async function findUserByEmail(email) {
  const needle = normalizeEmail(email)
  if (!needle) return null

  if (!usesDatabase()) {
    return findDemoUserByUsernameOrEmail(needle)
  }

  return findOne(`select ${USER_COLUMNS} from "User" where lower(email) = $1 limit 1`, [needle])
}

async function findUserByUsernameOrEmail(usernameOrEmail) {
  const needle = String(usernameOrEmail || '').trim()
  if (!needle) return null

  if (!usesDatabase()) {
    return findDemoUserByUsernameOrEmail(needle)
  }

  return findOne(
    `select ${USER_COLUMNS} from "User" where lower(username) = lower($1) or lower(email) = $2 limit 1`,
    [needle, normalizeEmail(needle)]
  )
}

async function findUserByProviderAccount(provider, providerAccountId) {
  if (!usesDatabase()) return null

  const result = await query(
    `
      select u.id, u.username, u.email, u."passwordHash" as "passwordHash", u.role, u.verified, u."avatarUrl" as "avatarUrl"
      from "ProviderAccount" pa
      inner join "User" u on u.id = pa."userId"
      where pa.provider = $1 and pa."providerAccountId" = $2
      limit 1
    `,
    [String(provider).toUpperCase(), String(providerAccountId)]
  )

  return mapUserRow(result.rows[0])
}

function sanitizeUsernameCandidate(value) {
  const candidate = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '.')
    .replace(/^[._]+|[._]+$/g, '')

  return candidate.length >= 3 ? candidate.slice(0, USERNAME_MAX_LENGTH) : 'player'
}

async function buildUniqueUsername(base) {
  const seed = sanitizeUsernameCandidate(base)
  let candidate = seed

  for (let counter = 2; await findUserByUsername(candidate); counter += 1) {
    const suffix = `.${counter}`
    candidate = `${seed.slice(0, Math.max(3, USERNAME_MAX_LENGTH - suffix.length))}${suffix}`
  }

  return candidate
}

async function updateUser(userId, changes) {
  if (!usesDatabase()) {
    return updateDemoUser(userId, changes)
  }

  const columns = Object.keys(changes)
  const assignments = columns.map((column, index) => `"${column}" = $${index + 2}`).join(', ')

  return findOne(
    `update "User" set ${assignments}, "updatedAt" = now() where id = $1 returning ${USER_COLUMNS}`,
    [userId, ...columns.map((column) => changes[column])]
  )
}

// matching on the old hash means two requests holding the same reset link cannot both succeed
async function replacePasswordHash(userId, previousHash, nextHash) {
  if (!usesDatabase()) {
    const user = await findUserById(userId)
    if (!user || user.passwordHash !== previousHash) return false
    updateDemoUser(userId, { passwordHash: nextHash, verified: true })
    return true
  }

  const result = await query(
    `
      update "User"
      set "passwordHash" = $3, verified = true, "updatedAt" = now()
      where id = $1 and "passwordHash" = $2
    `,
    [userId, previousHash, nextHash]
  )

  return result.rowCount > 0
}

async function upsertProviderAccount(userId, profile) {
  if (!usesDatabase()) return

  await query(
    `
      insert into "ProviderAccount" (id, "userId", provider, "providerAccountId", email, "displayName", "avatarUrl", "createdAt", "updatedAt")
      values ($1, $2, $3, $4, $5, $6, $7, now(), now())
      on conflict (provider, "providerAccountId")
      do update set
        "userId" = excluded."userId",
        email = excluded.email,
        "displayName" = excluded."displayName",
        "avatarUrl" = excluded."avatarUrl",
        "updatedAt" = now()
    `,
    [
      randomUUID(),
      userId,
      String(profile.provider).toUpperCase(),
      String(profile.providerAccountId),
      profile.email || null,
      profile.name || null,
      profile.avatarUrl || null
    ]
  )
}

module.exports = {
  buildUniqueUsername,
  createUnusablePasswordHash,
  createUser,
  findUserByEmail,
  findUserById,
  findUserByProviderAccount,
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
  upsertProviderAccount,
  usesDatabase,
  verifyPassword
}
