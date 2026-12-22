import { inject } from 'vitest'

import '../helpers/vitest-env.js'

// set before any app module loads, so lib/env and the connection pools see the test database
process.env.DATABASE_URL = inject('databaseUrl')
process.env.ADMIN_EMAILS = 'boss@playwise.dev'
