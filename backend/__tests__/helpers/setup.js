const express = require('express')

// a bare app for testing one router at a time, the full middleware stack is covered by appSecurity.test.js
function createTestApp() {
  const app = express()
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true }))
  return app
}

function mountRoutes(app, routes) {
  for (const [prefix, router] of Object.entries(routes)) {
    app.use(prefix, router)
  }

  const { errorHandler } = require('../../middleware/errorHandler')
  app.use(errorHandler)

  return app
}

module.exports = { createTestApp, mountRoutes }
