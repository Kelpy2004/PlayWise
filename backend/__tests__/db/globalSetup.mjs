import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

import EmbeddedPostgres from 'embedded-postgres'

const DATABASE_NAME = 'playwise_test'
const PRISMA_CLI = path.resolve('node_modules', 'prisma', 'build', 'index.js')

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function startEmbeddedPostgres() {
  const databaseDir = mkdtempSync(path.join(tmpdir(), 'playwise-pg-'))
  const port = await findFreePort()
  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    // Windows picks its own code page otherwise, which can't hold the rupee sign
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {}
  })

  await server.initialise()
  await server.start()
  await server.createDatabase(DATABASE_NAME)

  return {
    url: `postgresql://postgres:postgres@localhost:${port}/${DATABASE_NAME}`,
    stop: async () => {
      await server.stop()
      rmSync(databaseDir, { recursive: true, force: true })
    }
  }
}

// CI passes TEST_DATABASE_URL for its own Postgres service, locally we start a throwaway one
export default async function setup({ provide }) {
  const database = process.env.TEST_DATABASE_URL
    ? { url: process.env.TEST_DATABASE_URL, stop: async () => {} }
    : await startEmbeddedPostgres()

  // applying the real migrations also proves they build the schema the code expects
  execFileSync(process.execPath, [PRISMA_CLI, 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: database.url },
    stdio: 'pipe'
  })

  provide('databaseUrl', database.url)

  return database.stop
}
