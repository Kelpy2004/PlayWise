const nodemailer = require('nodemailer')

const { env } = require('../lib/env')
const { logger } = require('../lib/logger')

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email'
const SEND_TIMEOUT_MS = 10_000

let transporter = null

function usesBrevo() {
  return env.EMAIL_PROVIDER === 'brevo'
}

function canSendEmail() {
  if (!env.EMAIL_FROM) return false
  if (usesBrevo()) return Boolean(env.BREVO_API_KEY)
  return Boolean(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS)
}

// accepts "PlayWise <hello@example.com>" or a bare address
function parseAddress(value) {
  const match = /^"?([^"<]*)"?\s*<(.+)>$/.exec(value.trim())
  if (!match) return { email: value.trim() }

  const name = match[1].trim()
  return { ...(name ? { name } : {}), email: match[2] }
}

// Render's free plan blocks the SMTP ports, so the live site has to send over HTTPS
async function sendWithBrevo({ to, subject, html }) {
  const response = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: parseAddress(env.EMAIL_FROM),
      to: [{ email: to }],
      ...(env.EMAIL_REPLY_TO ? { replyTo: parseAddress(env.EMAIL_REPLY_TO) } : {}),
      subject,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS)
  })
  const body = await response.json().catch(() => ({}))

  if (!response.ok) throw new Error(`Brevo returned ${response.status}: ${body.message || 'no reason given'}`)
  return body.messageId
}

async function sendWithSmtp({ to, subject, html }) {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    connectionTimeout: SEND_TIMEOUT_MS,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
  })
  const result = await transporter.sendMail({
    from: env.EMAIL_FROM,
    to,
    replyTo: env.EMAIL_REPLY_TO || undefined,
    subject,
    html
  })
  return result.messageId
}

async function sendEmail(message) {
  if (!canSendEmail()) {
    return { ok: false, status: 'SKIPPED', error: 'Email transport is not configured.' }
  }

  try {
    const providerId = usesBrevo() ? await sendWithBrevo(message) : await sendWithSmtp(message)
    return { ok: true, status: 'SENT', providerId: providerId || null }
  } catch (error) {
    logger.error({ error, to: message.to, subject: message.subject }, 'Email send failed')
    return { ok: false, status: 'FAILED', error: error.message }
  }
}

module.exports = {
  canSendEmail,
  sendEmail
}
