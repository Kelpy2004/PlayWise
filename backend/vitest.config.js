const { defineConfig } = require('vitest/config')

module.exports = defineConfig({
  envDir: './__tests__',
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    setupFiles: ['./__tests__/helpers/vitest-env.js'],
    include: ['__tests__/**/*.test.js'],
    exclude: ['__tests__/db/**', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      include: ['app.js', 'routes/**', 'services/**', 'utils/**', 'middleware/**', 'lib/**'],
      exclude: ['node_modules', '__tests__', 'data']
    }
  }
})
