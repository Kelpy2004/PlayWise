const { inferTournamentStatus, runsTooLong } = require('../../utils/tournamentStatus')
const { mapFaceitChampionship } = require('../../utils/faceitProvider')

const HOUR = 60 * 60 * 1000
const now = new Date('2026-12-22T12:00:00Z')
const hoursFromNow = (hours) => new Date(now.getTime() + hours * HOUR).toISOString()

describe('inferTournamentStatus', () => {
  it('follows the start and end times', () => {
    expect(inferTournamentStatus({ startsAt: hoursFromNow(2) }, now)).toBe('UPCOMING')
    expect(inferTournamentStatus({ startsAt: hoursFromNow(-2), endsAt: hoursFromNow(2) }, now)).toBe('LIVE_NOW')
    expect(inferTournamentStatus({ startsAt: hoursFromNow(-4), endsAt: hoursFromNow(-2) }, now)).toBe('ENDED')
  })

  it('does not leave an event without an end time live forever', () => {
    expect(inferTournamentStatus({ startsAt: hoursFromNow(-3), endsAt: null }, now)).toBe('LIVE_NOW')
    expect(inferTournamentStatus({ startsAt: hoursFromNow(-30), endsAt: null }, now)).toBe('ENDED')
  })
})

describe('runsTooLong', () => {
  it('keeps a pro league split and drops a page left open for months', () => {
    expect(runsTooLong({ startsAt: hoursFromNow(-600), endsAt: hoursFromNow(700) })).toBe(false)
    expect(runsTooLong({ startsAt: hoursFromNow(-600), endsAt: hoursFromNow(3000) })).toBe(true)
    expect(runsTooLong({ startsAt: hoursFromNow(-2), endsAt: null })).toBe(false)
  })
})

describe('mapFaceitChampionship', () => {
  it('reads FACEIT times as milliseconds', () => {
    const mapped = mapFaceitChampionship({
      championship_id: 'abc',
      name: 'Dota 2 Cup',
      game_id: 'dota2',
      championship_start: Date.parse('2026-12-25T18:00:00Z'),
      subscription_end: Date.parse('2026-12-25T17:00:00Z')
    })

    expect(mapped.startsAt).toBe('2026-12-25T18:00:00.000Z')
    expect(mapped.metadata.registrationClosesAt).toBe('2026-12-25T17:00:00.000Z')
  })

  it('leaves the start empty when an abandoned event never had one', () => {
    expect(mapFaceitChampionship({ championship_id: 'abc', name: 'test', championship_start: 0 }).startsAt).toBeNull()
  })
})
