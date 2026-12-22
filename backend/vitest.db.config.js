const { defineConfig } = require('vitest/config')

// runs the same code paths production uses, against a real Postgres built from the migrations
module.exports = defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['__tests__/db/**/*.test.js'],
    globalSetup: ['./__tests__/db/globalSetup.mjs'],
    setupFiles: ['./__tests__/db/setup.mjs'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000
  }
})
