const { verifySessionToken } = require('../lib/tokens')

function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization || ''
  if (!authHeader.startsWith('Bearer ')) return null
  return authHeader.slice(7).trim()
}

function optionalAuth(req, _res, next) {
  const token = getTokenFromRequest(req)
  if (!token) {
    req.user = null
    return next()
  }

  try {
    req.user = verifySessionToken(token)
  } catch {
    req.user = null
  }

  next()
}

function requireAuth(req, res, next) {
  const token = getTokenFromRequest(req)
  if (!token) {
    return res.status(401).json({ message: 'Authentication required.' })
  }

  try {
    req.user = verifySessionToken(token)
    next()
  } catch {
    res.status(401).json({ message: 'Invalid or expired session.' })
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' })
  }

  next()
}

module.exports = {
  optionalAuth,
  requireAuth,
  requireAdmin
}
