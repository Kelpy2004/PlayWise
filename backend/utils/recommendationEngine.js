function computeAverageRating(game = {}) {
  const ratings = Object.values(game.structuredRatings || {})
  if (!ratings.length) return null
  return ratings.reduce((total, value) => total + Number(value || 0), 0) / ratings.length
}

function formatDecisionLabel(decision) {
  return String(decision || '')
    .replaceAll('_', ' ')
    .toLowerCase()
}

async function buildRecommendation(game, { priceSnapshot = null } = {}) {
  const averageRating = computeAverageRating(game) || 0
  const valueScore = Number(game.valueRating?.score || averageRating || 0)
  const timing = priceSnapshot?.timing || null

  const reasons = []
  let confidence = 0.68
  let decision = 'WAIT_FOR_SALE'
  let summary = 'This looks promising, but there is not enough signal yet for an aggressive recommendation.'
  const alternativeSlug = (game.similarGames || [])[0] || null

  if (valueScore >= 8.5 && averageRating >= 8) {
    decision = 'BUY_NOW'
    confidence = 0.84
    reasons.push('The game scores well on overall quality and value.')
  }

  if (timing?.decision === 'BUY_NOW') {
    decision = 'BUY_NOW'
    confidence = Math.max(confidence, timing.confidence || 0.86)
    reasons.push(`Price timing model leans ${formatDecisionLabel(timing.decision)} right now.`)
  } else if (timing?.decision === 'WAIT_FOR_DROP') {
    decision = 'WAIT_FOR_SALE'
    confidence = Math.max(confidence, timing.confidence || 0.78)
    reasons.push(
      timing.forecastWindowDays
        ? `Price timing model sees a likely drop window within roughly ${timing.forecastWindowDays} days.`
        : 'Price timing model thinks a stronger discount is still more likely than not.'
    )
  } else if (timing?.decision === 'FAIR_PRICE' && decision === 'WAIT_FOR_SALE') {
    confidence = Math.max(confidence, 0.72)
    reasons.push('Current pricing sits close to the normal sale band, so buying now is not a bad value move.')
  }

  if (priceSnapshot?.bestDeal?.cut && priceSnapshot.bestDeal.cut >= 35 && decision !== 'WAIT_FOR_SALE') {
    decision = 'BUY_NOW'
    confidence = Math.max(confidence, 0.88)
    reasons.push('There is a meaningful live discount right now.')
  } else if (priceSnapshot?.bestDeal && !priceSnapshot.live) {
    reasons.push('Price tracking is not fully live right now, so the value signal is softer.')
  }

  if (game.bugStatus?.label?.toLowerCase().includes('minor')) {
    reasons.push('The game still carries some minor technical issues to consider.')
  } else if (game.bugStatus?.label?.toLowerCase().includes('stable')) {
    reasons.push('The technical stability signal is favorable.')
  }

  if (decision === 'BUY_NOW') {
    summary = timing?.summary
      ? `${timing.summary} Its quality and value scores support that call.`
      : 'PlayWise would lean toward buying or playing this now based on quality, value and stability.'
  } else if (timing?.summary) {
    summary = timing.summary
  }

  if (!reasons.length) {
    reasons.push('More user preference and pricing history data would strengthen this recommendation.')
  }

  return {
    decision,
    confidence,
    summary,
    reasons: reasons.slice(0, 5),
    alternativeSlug
  }
}

module.exports = {
  buildRecommendation
}
