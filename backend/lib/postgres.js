const { Pool } = require('pg')
const { env } = require('./env')
const { normalizeRuntimeDatabaseUrl } = require('./databaseUrl')

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

let pool = null

function hasPostgresUrl() {
  return Boolean(process.env.DATABASE_URL)
}

function sanitizeConnectionString(rawUrl) {
  if (!rawUrl) return null

  try {
    const parsed = new URL(normalizeRuntimeDatabaseUrl(rawUrl))

    parsed.searchParams.delete('sslmode')

    return parsed.toString()
  } catch {
    return rawUrl
  }
}

// local and CI databases run without TLS. hosted ones (Supabase) require it, and their
// pooler certificate is signed by Supabase's own CA, which node does not ship
function usesTls(connectionString) {
  try {
    return !LOCAL_HOSTS.has(new URL(connectionString).hostname)
  } catch {
    return true
  }
}

function createPool() {
  if (!hasPostgresUrl()) {
    return null
  }

  const runtimeUrl = normalizeRuntimeDatabaseUrl(process.env.DATABASE_URL)
  const connectionString = sanitizeConnectionString(runtimeUrl)
  const isSupabasePooler = Boolean(runtimeUrl && runtimeUrl.includes('pooler.supabase.com'))

  return new Pool({
    connectionString,
    ssl: usesTls(connectionString) ? { rejectUnauthorized: false } : false,
    max: Math.max(1, Math.min(isSupabasePooler ? 6 : 20, Number(env.PG_POOL_MAX) || (isSupabasePooler ? 3 : 5))),
    idleTimeoutMillis: Math.max(1_000, Number(env.PG_IDLE_TIMEOUT_MS) || 10_000),
    connectionTimeoutMillis: Math.max(5_000, Number(env.PG_CONNECTION_TIMEOUT_MS) || 30_000)
  })
}

function getPool() {
  if (!hasPostgresUrl()) {
    return null
  }

  if (!pool) {
    pool = createPool()
  }

  return pool
}

async function query(text, params = []) {
  const clientPool = getPool()

  if (!clientPool) {
    throw new Error('DATABASE_URL is not configured.')
  }

  return clientPool.query(text, params)
}

async function withTransaction(run) {
  const clientPool = getPool()

  if (!clientPool) {
    throw new Error('DATABASE_URL is not configured.')
  }

  const client = await clientPool.connect()

  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

module.exports = {
  hasPostgresUrl,
  query,
  withTransaction
}
