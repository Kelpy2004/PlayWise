const { createHash } = require('crypto')

const { query, withTransaction } = require('../lib/postgres')
const {
  findRuntimeEmailVerificationTokenByHash,
  markRuntimeEmailVerificationTokenUsed,
  updateDemoUser
} = require('../utils/runtimeStore')
const { usesDatabase } = require('./userAccounts')

function hashToken(token) {
  return createHash('sha256').update(String(token || '')).digest('hex')
}

async function findTokenRecord(tokenHash) {
  if (!usesDatabase()) {
    return findRuntimeEmailVerificationTokenByHash(tokenHash)
  }

  const result = await query(
    `select "userId", "expiresAt", "usedAt" from "EmailVerificationToken" where "tokenHash" = $1 limit 1`,
    [tokenHash]
  )

  return result.rows[0] || null
}

async function markVerified(userId, tokenHash) {
  if (!usesDatabase()) {
    markRuntimeEmailVerificationTokenUsed(tokenHash)
    return updateDemoUser(userId, { verified: true })
  }

  return withTransaction(async (client) => {
    const result = await client.query(
      `update "User" set verified = true, "updatedAt" = now() where id = $1 returning id, username, email`,
      [userId]
    )
    await client.query(`update "EmailVerificationToken" set "usedAt" = now() where "tokenHash" = $1`, [tokenHash])
    return result.rows[0] || null
  })
}

// status is one of: invalid, used, expired, verified
async function verifyEmailToken(token) {
  const tokenHash = hashToken(token)
  const record = token ? await findTokenRecord(tokenHash) : null

  if (!record) return { status: 'invalid', user: null }
  if (record.usedAt) return { status: 'used', user: null }
  if (new Date(record.expiresAt).getTime() < Date.now()) return { status: 'expired', user: null }

  const user = await markVerified(record.userId, tokenHash)
  return { status: user ? 'verified' : 'invalid', user }
}

module.exports = { verifyEmailToken }
