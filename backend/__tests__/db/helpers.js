const { query } = require('../../lib/postgres')

// wipes every table the app owns so each test starts empty, migrations bookkeeping stays
async function resetDatabase() {
  const result = await query(`
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> '_prisma_migrations'
  `)
  const tables = result.rows.map((row) => `"${row.tablename}"`).join(', ')
  await query(`truncate ${tables} restart identity cascade`)
}

module.exports = { resetDatabase }
