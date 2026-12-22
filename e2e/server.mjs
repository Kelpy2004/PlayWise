// serves the built site with the real API and a throwaway Postgres, and blocks every call to the outside
import { createRequire } from 'node:module'

import '../backend/__tests__/helpers/vitest-env.js'
import startDatabase from '../backend/__tests__/db/globalSetup.mjs'

await startDatabase({ provide: (_name, url) => { process.env.DATABASE_URL = url } })
// every test comes from one address
process.env.API_RATE_LIMIT_MAX = '10000'
process.env.AUTH_RATE_LIMIT_MAX = '1000'

const require = createRequire(import.meta.url)
const { createApp } = require('../backend/app')
const { connectPrisma } = require('../backend/lib/prisma')
const { ensureGamesSeeded } = require('../backend/utils/gameCatalog')
const { ensureTournamentsSeeded } = require('../backend/utils/tournamentCatalog')

await connectPrisma()
await ensureGamesSeeded()
await ensureTournamentsSeeded()
createApp().listen(4173, () => console.log('ready on http://localhost:4173'))
