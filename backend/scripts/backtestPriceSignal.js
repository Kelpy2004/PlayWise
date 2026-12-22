// replays the stored price history to see how often the price signal was right, only reads the database
require('dotenv').config({ quiet: true })

const { connectPrisma, disconnectPrisma, getPrisma, isDatabaseReady } = require('../lib/prisma')
const { buildTimingInsight } = require('../utils/priceIntelligence')

const DAY = 24 * 60 * 60 * 1000
const WINDOW_DAYS = 30
const LOWER_PRICE = 0.9 // a drop only counts from 10%
const HISTORY_NEEDED_DAYS = 120
const DECISIONS = ['BUY_NOW', 'FAIR_PRICE', 'WATCH_CLOSELY', 'WAIT_FOR_DROP']

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length
const percent = (share) => `${(100 * share).toFixed(1)}%`

// the lowest price over all shops, one entry each time it changes
function buildLowestPrices(points) {
  const byShop = new Map()
  const lowest = []
  for (const point of points) {
    byShop.set(point.store, point)
    const best = [...byShop.values()].reduce((a, b) => (b.amount < a.amount ? b : a))
    const previous = lowest[lowest.length - 1]
    if (!previous || Math.abs(previous.amount - best.amount) / previous.amount > 0.02) {
      lowest.push({ time: point.time, amount: best.amount, cut: best.cut || 0 })
    }
  }
  return lowest
}

function priceAt(lowest, time) {
  return lowest.findLast((entry) => entry.time <= time)
}

function describe(lowest, now, time) {
  const past = lowest.filter((entry) => entry.time <= time)
  const amounts = past.map((entry) => entry.amount)
  const isLower = (entry) => entry.amount <= now.amount * LOWER_PRICE

  const halfYear = []
  for (let days = 1; days <= 180; days += 3) halfYear.push(priceAt(lowest, time - days * DAY))
  const known = halfYear.filter(Boolean)
  const drops = past.filter((entry, i) => i && entry.time > time - 180 * DAY && entry.amount <= past[i - 1].amount * LOWER_PRICE)
  const lastLower = past.findLastIndex(isLower)
  const daysSinceLower = lastLower < 0 ? 400 : (time - (past[lastLower + 1]?.time ?? time)) / DAY

  return [
    Math.log(now.amount / Math.min(...amounts)),
    Math.log(Math.max(...amounts) / now.amount),
    known.filter(isLower).length / Math.max(known.length, 1),
    Math.min(drops.length, 8),
    Math.min(daysSinceLower, 400),
    Math.min((time - now.time) / DAY, 120)
  ]
}

function buildChecks(slug, points) {
  const lowest = buildLowestPrices(points)
  const checks = []
  if (lowest.length < 2) return checks

  const lastTime = points[points.length - 1].time - WINDOW_DAYS * DAY
  for (let time = points[0].time + HISTORY_NEEDED_DAYS * DAY; time <= lastTime; time += 7 * DAY) {
    const now = priceAt(lowest, time)
    const known = points.filter((point) => point.time <= time)
    // the signal reads the clock, so move the history up to today instead
    const shift = Date.now() - time
    const { decision, dropProbability } = buildTimingInsight({
      historyPoints: known.map((point) => ({ ...point, timestamp: new Date(point.time + shift).toISOString() })),
      bestDeal: now,
      historicalLow: { amount: Math.min(...lowest.filter((entry) => entry.time <= time).map((entry) => entry.amount)) }
    })
    checks.push({
      slug,
      time,
      decision,
      dropProbability,
      dropped: lowest.some((entry) => entry.time > time && entry.time <= time + WINDOW_DAYS * DAY && entry.amount <= now.amount * LOWER_PRICE),
      features: describe(lowest, now, time)
    })
  }
  return checks
}

// logistic regression, small enough to need no library
function trainModel(checks) {
  const columns = checks[0].features.map((_, i) => checks.map((check) => check.features[i]))
  const means = columns.map(mean)
  const spreads = columns.map((column, i) => Math.sqrt(mean(column.map((value) => (value - means[i]) ** 2))) || 1)
  const scale = (features) => [1, ...features.map((value, i) => (value - means[i]) / spreads[i])]
  const weights = Array(means.length + 1).fill(0)
  const predict = (row) => 1 / (1 + Math.exp(-row.reduce((total, value, i) => total + value * weights[i], 0)))

  const rows = checks.map((check) => scale(check.features))
  for (let round = 0; round < 1500; round += 1) {
    const errors = rows.map((row, i) => predict(row) - Number(checks[i].dropped))
    weights.forEach((weight, j) => {
      const slope = mean(errors.map((error, i) => error * rows[i][j]))
      weights[j] = weight - 0.5 * (slope + (j ? 0.01 * weight : 0))
    })
  }
  return (check) => predict(scale(check.features))
}

function report(title, checks, predictors) {
  console.log(`\n${title}: ${checks.length} checks, a lower price followed in ${percent(mean(checks.map((check) => Number(check.dropped))))}`)
  for (const [name, predict] of predictors) {
    const chances = checks.map(predict)
    const right = mean(checks.map((check, i) => Number(chances[i] >= 0.5 === check.dropped)))
    const error = mean(checks.map((check, i) => (chances[i] - Number(check.dropped)) ** 2))
    console.log(`  ${name.padEnd(16)} right ${percent(right).padStart(6)}   squared error ${error.toFixed(3)}`)
  }
}

async function main() {
  await connectPrisma()
  if (!isDatabaseReady()) throw new Error('Set DATABASE_URL to a database with price history.')

  const entries = await getPrisma().priceHistoryEntry.findMany({ where: { currency: 'INR' }, orderBy: { recordedAt: 'asc' } })
  const byGame = Map.groupBy(entries.map((entry) => ({ ...entry, time: entry.recordedAt.getTime() })), (entry) => entry.gameSlug)
  const checks = [...byGame].flatMap(([slug, points]) => buildChecks(slug, points))

  console.log('What the signal said, and how often a price at least 10% lower came within 30 days:')
  for (const decision of DECISIONS) {
    const group = checks.filter((check) => check.decision === decision)
    if (group.length) console.log(`  ${decision.padEnd(14)} ${percent(mean(group.map((check) => Number(check.dropped)))).padStart(6)} of ${group.length} checks`)
  }

  const signal = ['signal', (check) => check.dropProbability]

  const slugs = [...new Set(checks.map((check) => check.slug))].sort()
  const groupOf = new Map(slugs.map((slug, i) => [slug, i % 5]))
  const models = [0, 1, 2, 3, 4].map((group) => trainModel(checks.filter((check) => groupOf.get(check.slug) !== group)))
  report(`${slugs.length} games, the model never saw the game`, checks, [signal, ['trained model', (check) => models[groupOf.get(check.slug)](check)]])

  const times = checks.map((check) => check.time).sort((a, b) => a - b)
  const split = times[Math.floor(times.length * 0.65)]
  const earlier = trainModel(checks.filter((check) => check.time + WINDOW_DAYS * DAY <= split))
  report('Later dates, the model only saw earlier ones', checks.filter((check) => check.time > split), [signal, ['trained model', earlier]])
}

main()
  .catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => disconnectPrisma())
