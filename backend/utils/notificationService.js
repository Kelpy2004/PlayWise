const { getPrisma } = require('../lib/prisma')
const { sendEmail } = require('./emailService')
const { dealAlertEmail, priceAlertEmail, tournamentDigestEmail } = require('./emailTemplates')

const RETRY_AFTER_MS = 60 * 60 * 1000

const TEMPLATES = {
  PRICE_DROP: priceAlertEmail,
  PRICE_TARGET: priceAlertEmail,
  DEAL_ALERT: dealAlertEmail
}

function deliveryRow({ email, userId, result, ...rest }) {
  return {
    ...rest,
    status: result.status,
    recipientEmail: email,
    userId: userId || null,
    errorMessage: result.error || null,
    sentAt: result.ok ? new Date() : null
  }
}

// the jobs run every few minutes, so without a pause a dead mail server gets a failed row per alert per run
async function findFailingRecipients(emails) {
  const failures = await getPrisma().notificationDelivery.findMany({
    where: {
      status: 'FAILED',
      recipientEmail: { in: emails },
      createdAt: { gt: new Date(Date.now() - RETRY_AFTER_MS) }
    },
    distinct: ['recipientEmail'],
    select: { recipientEmail: true }
  })
  return new Set(failures.map((failure) => failure.recipientEmail))
}

async function sendTypedNotification({ type, email, userId, gameSlug = null, payload }) {
  const { subject, html } = TEMPLATES[type]({ ...payload, email })
  const result = await sendEmail({ to: email, subject, html })
  await getPrisma().notificationDelivery.create({ data: deliveryRow({ type, email, userId, result, gameSlug, payload }) })
  return result.ok
}

async function sendTournamentDigest({ email, userId, announcements }) {
  const { subject, html } = tournamentDigestEmail({ email, announcements })
  const result = await sendEmail({ to: email, subject, html })

  // a row per event is what stops repeats, a failed send only needs one
  const logged = result.ok ? announcements : announcements.slice(0, 1)
  await getPrisma().notificationDelivery.createMany({
    data: logged.map(({ type, tournament }) =>
      deliveryRow({
        type,
        email,
        userId,
        result,
        gameSlug: tournament.gameSlug,
        tournamentId: tournament.id,
        payload: { tournamentTitle: tournament.title, startsAt: tournament.startsAt, tournamentSlug: tournament.slug }
      })
    )
  })
  return result.ok
}

module.exports = {
  findFailingRecipients,
  sendTournamentDigest,
  sendTypedNotification
}
