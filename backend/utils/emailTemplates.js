const { env } = require('../lib/env')
const { signUnsubscribeToken } = require('../lib/tokens')

function siteUrl(path) {
  const origin = (env.APP_ORIGIN || 'https://playwise.gg').replace(/\/+$/, '')
  if (!path || path.startsWith('http')) return path || origin
  return origin + (path.startsWith('/') ? path : `/${path}`)
}

function buildUnsubscribeUrl(email, alerts) {
  const query = new URLSearchParams({ alerts, token: signUnsubscribeToken(email, alerts) })
  return siteUrl(`/unsubscribe?${query}`)
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, '&#96;')
}

function renderLayout({ title, heading, intro, bodyLines = [], ctaLabel, ctaUrl, footerNote, unsubscribeUrl }) {
  const bodyHtml = bodyLines
    .map((line) => `<p style="margin:0 0 10px;line-height:1.55;color:#1b2a36;">${escapeHtml(line)}</p>`)
    .join('')
  const ctaHtml = ctaLabel && ctaUrl
    ? `<p style="margin:18px 0 0;"><a href="${escapeAttribute(ctaUrl)}" style="display:inline-block;padding:10px 16px;border-radius:10px;background:#b1fa50;color:#0b1600;text-decoration:none;font-weight:700;">${escapeHtml(ctaLabel)}</a></p>`
    : ''
  const unsubscribeHtml = unsubscribeUrl
    ? ` <a href="${escapeAttribute(unsubscribeUrl)}" style="color:#6b7f91;">Unsubscribe</a>`
    : ''

  return {
    subject: String(title || ''),
    html: `
      <div style="font-family:Arial,sans-serif;background:#f7fafc;padding:24px;">
        <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e9eef3;border-radius:14px;padding:22px;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.12em;color:#5f7384;text-transform:uppercase;">PlayWise Notifications</p>
          <h2 style="margin:0 0 10px;color:#0f1a24;">${escapeHtml(heading)}</h2>
          <p style="margin:0 0 16px;line-height:1.55;color:#425564;">${escapeHtml(intro)}</p>
          ${bodyHtml}
          ${ctaHtml}
          <hr style="border:none;border-top:1px solid #edf2f7;margin:18px 0;" />
          <p style="margin:0;font-size:12px;color:#6b7f91;">${escapeHtml(footerNote || 'You are receiving this because you subscribed in PlayWise.')}${unsubscribeHtml}</p>
        </div>
      </div>
    `.trim()
  }
}

function priceAlertEmail({ email, gameTitle, gameSlug, currentPrice, targetPrice, reason }) {
  return renderLayout({
    title: `PlayWise price alert: ${gameTitle}`,
    heading: `Price update for ${gameTitle}`,
    intro: reason === 'TARGET_REACHED'
      ? 'Your target price has been reached.'
      : 'A new lower price has been detected compared to the last tracked value.',
    bodyLines: [
      `Current price: ${currentPrice}`,
      targetPrice != null ? `Your target price: ${targetPrice}` : 'No target price was set for this alert.',
      'Open PlayWise to review live stores and timing signals.'
    ],
    ctaLabel: 'Open game page',
    ctaUrl: siteUrl(`/games/${gameSlug}`),
    footerNote: 'You are receiving this because you set a price alert on PlayWise.',
    unsubscribeUrl: buildUnsubscribeUrl(email, 'price')
  })
}

function tournamentDigestEmail({ email, announcements }) {
  const soon = announcements.filter(({ type }) => type === 'TOURNAMENT_SOON')
  const live = announcements.filter(({ type }) => type === 'TOURNAMENT_LIVE')
  const listed = [...soon, ...live].slice(0, 10)
  const hiddenCount = announcements.length - listed.length
  const summary = [soon.length && `${soon.length} starting soon`, live.length && `${live.length} live now`]
    .filter(Boolean)
    .join(', ')

  return renderLayout({
    title: `PlayWise tournaments: ${summary}`,
    heading: `Tournaments: ${summary}`,
    intro: 'These events match the tournament alerts you set up.',
    bodyLines: [
      ...listed.map(({ type, tournament }) =>
        type === 'TOURNAMENT_LIVE'
          ? `Live now: ${tournament.title}`
          : `Starts ${new Date(tournament.startsAt).toLocaleString('en-US', { timeZone: 'UTC' })} UTC: ${tournament.title}`
      ),
      ...(hiddenCount ? [`And ${hiddenCount} more on PlayWise.`] : [])
    ],
    ctaLabel: 'Open tournaments',
    ctaUrl: siteUrl('/tournaments'),
    unsubscribeUrl: buildUnsubscribeUrl(email, 'tournaments')
  })
}

function welcomeEmail({ username, loginUrl }) {
  return renderLayout({
    title: 'Welcome to PlayWise',
    heading: 'Welcome to PlayWise',
    intro: `Hi ${username}, your account is now active and ready to use.`,
    bodyLines: [
      'You can now sign in, save your wishlist, react to games, and join the rest of your PlayWise activity from one account.'
    ],
    ctaLabel: 'Open PlayWise',
    ctaUrl: loginUrl,
    footerNote: 'You are receiving this because a PlayWise account was confirmed for your email address.'
  })
}

function dealAlertEmail({ email, freeGames = [], discounts = [], totalFree = 0, totalDiscounts = 0 }) {
  const freeLines = freeGames.slice(0, 5).map(
    (g) => `FREE: ${g.title} on ${g.store}${g.endsAt ? ` (ends ${new Date(g.endsAt).toLocaleDateString()})` : ''}`
  )
  const discountLines = discounts.slice(0, 5).map(
    (d) => `${d.discountPct}% off: ${d.title} on ${d.store}, ${d.currency} ${d.dealPrice} (was ${d.currency} ${d.originalPrice})`
  )

  const bodyLines = []
  if (freeLines.length) {
    bodyLines.push(`🎮 ${totalFree} free game${totalFree === 1 ? '' : 's'} available:`)
    bodyLines.push(...freeLines)
  }
  if (discountLines.length) {
    bodyLines.push(`🔥 ${totalDiscounts} deal${totalDiscounts === 1 ? '' : 's'} found:`)
    bodyLines.push(...discountLines)
  }
  if (!bodyLines.length) {
    bodyLines.push('New gaming deals have been detected across multiple platforms.')
  }

  return renderLayout({
    title: 'PlayWise Deal Alert',
    heading: 'New Gaming Deals Detected',
    intro: 'Free games or deep discounts have been spotted across platforms you care about.',
    bodyLines,
    ctaLabel: 'View All Deals',
    ctaUrl: siteUrl('/deals'),
    footerNote: 'You are receiving this because you subscribed to deal alerts on PlayWise.',
    unsubscribeUrl: buildUnsubscribeUrl(email, 'deals')
  })
}

function passwordResetEmail({ username, resetUrl, expiresInMinutes }) {
  return renderLayout({
    title: 'Reset your PlayWise password',
    heading: 'Password reset request',
    intro: `Hi ${username}, we received a request to reset your password.`,
    bodyLines: [
      'Use the button below to set a new password for your account.',
      `This link will expire in ${expiresInMinutes} minute${expiresInMinutes === 1 ? '' : 's'}.`,
      'If you did not request this reset, you can safely ignore this email.'
    ],
    ctaLabel: 'Reset password',
    ctaUrl: resetUrl,
    footerNote: 'This security email was sent because a password reset was requested for your PlayWise account.'
  })
}

function signInNoticeEmail({ username, providerLabel, siteUrl }) {
  return renderLayout({
    title: `PlayWise sign-in via ${providerLabel}`,
    heading: `You just signed in with ${providerLabel}`,
    intro: `Hi ${username}, this is a quick heads-up that your PlayWise account was accessed with ${providerLabel}.`,
    bodyLines: [
      'If this was you, no action is needed.',
      'If this was not you, change your sign-in method and review your connected account immediately.'
    ],
    ctaLabel: 'Open PlayWise',
    ctaUrl: siteUrl,
    footerNote: 'This security notice helps you spot unexpected account access.'
  })
}

module.exports = {
  dealAlertEmail,
  passwordResetEmail,
  priceAlertEmail,
  signInNoticeEmail,
  tournamentDigestEmail,
  welcomeEmail
}
