const pino = require('pino')
const pinoHttp = require('pino-http')

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  // pino only expands errors logged as `err`, under any other key they print as {}
  serializers: { error: pino.stdSerializers.err },
  // session tokens and cookies must never end up in log storage
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]']
})

const httpLogger = pinoHttp({
  logger,
  // the ip rate limits see, so a wrong TRUST_PROXY shows up as the same proxy address on every line
  customProps: (req) => ({ clientIp: req.ip }),
  customLogLevel(_req, res, error) {
    if (error || res.statusCode >= 500) return 'error'
    if (res.statusCode >= 400) return 'warn'
    return 'info'
  },
  customSuccessMessage(req, res) {
    return `${req.method} ${req.url} completed with ${res.statusCode}`
  },
  customErrorMessage(req, res) {
    return `${req.method} ${req.url} failed with ${res.statusCode}`
  }
})

module.exports = {
  logger,
  httpLogger
}
