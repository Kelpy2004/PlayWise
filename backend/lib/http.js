class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message)
    this.statusCode = statusCode
    this.details = details
  }
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const HOUR = 60 * 60

// vercel answers from its own copy and refreshes it in the background, so visitors rarely wait for this server
function allowCdnCopy(res, { fresh, stale, browser = 60 }) {
  res.set('Cache-Control', `public, max-age=${browser}`)
  res.set('Vercel-CDN-Cache-Control', `max-age=${fresh}, stale-while-revalidate=${stale}, stale-if-error=${stale}`)
}

module.exports = {
  ApiError,
  HOUR,
  allowCdnCopy,
  asyncHandler
}
