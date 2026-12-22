// providers often leave out the end time, so a started event without one counts as over after a day
const OPEN_ENDED_MS = 24 * 60 * 60 * 1000
// pro league splits stay under two months, start.gg placeholder pages stay open for years
const MAX_LENGTH_MS = 60 * 24 * 60 * 60 * 1000

function inferTournamentStatus({ startsAt, endsAt }, now = new Date()) {
  const start = new Date(startsAt).getTime()
  if (!(start <= now.getTime())) return 'UPCOMING'

  const end = endsAt ? new Date(endsAt).getTime() : start + OPEN_ENDED_MS
  return end > now.getTime() ? 'LIVE_NOW' : 'ENDED'
}

function runsTooLong({ startsAt, endsAt }) {
  return Boolean(endsAt) && new Date(endsAt) - new Date(startsAt) > MAX_LENGTH_MS
}

module.exports = { OPEN_ENDED_MS, inferTournamentStatus, runsTooLong }
