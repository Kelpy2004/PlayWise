const { ZodError } = require('zod')

const { ApiError } = require('../lib/http')
const { logger } = require('../lib/logger')
const { isDatabaseReady } = require('../lib/prisma')
const { captureException } = require('../lib/sentry')
const { recordRuntimeError } = require('../utils/runtimeStore')

function toApiError(err) {
  if (err instanceof ApiError) return err
  if (err instanceof ZodError) return new ApiError(400, 'Invalid request.', err.flatten())
  return new ApiError(500, 'Something went wrong on the server.')
}

// express needs all 4 params to see this as error middleware, keep _next
function errorHandler(err, req, res, _next) {
  const { statusCode, message, details } = toApiError(err)
  const context = { path: req.originalUrl, method: req.method, userId: req.user?.id || null }

  // 4xx are expected client mistakes that the request logger already records, only server faults get a stack and an alert
  if (statusCode >= 500) {
    logger.error({ err, statusCode, ...context }, 'Request failed')
    captureException(err, { ...context, extra: { statusCode } })
  }

  if (!isDatabaseReady()) {
    recordRuntimeError({ message, ...context, stack: err.stack, createdAt: new Date().toISOString() })
  }

  res.status(statusCode).json({
    message,
    ...(statusCode < 500 && details ? { details } : {})
  })
}

module.exports = { errorHandler }
