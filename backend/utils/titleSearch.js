const ROMAN_NUMERALS = new Map(Object.entries({
  ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
  xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16'
}))
const FILLER_WORDS = new Set(['a', 'an', 'and', 'of', 'the'])

const EXACT = 0.8
const CLOSE = 0.55

function toWords(text) {
  return String(text)
    .replace(/[®™©'’]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => ROMAN_NUMERALS.get(word) || word)
}

// how many letters have to change, counting two swapped neighbours as one
function countTypos(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let beforePrevious = []
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1]
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1)
      }
    }
    if (Math.min(...current) > limit) return limit + 1
    beforePrevious = previous
    previous = current
  }
  return previous[b.length]
}

function hasTypo(typed, word) {
  // a wrong digit is a different game, not a typo
  if (typed.length < 3 || /\d/.test(typed)) return false
  // one letter turns "ded" into "red" as easily as "dead", so short words have to start the same
  if (typed.length === 3 && (word.length < 3 || typed[0] !== word[0])) return false
  const allowed = typed.length >= 8 ? 2 : 1
  return countTypos(typed, word, allowed) <= allowed
}

function scoreWord(typed, entry) {
  if (entry.words.includes(typed)) return 1
  // gta, rdr2, botw
  if (typed.length > 2 ? entry.initials.includes(typed) : typed.length > 1 && entry.initials.startsWith(typed)) return 0.9
  if (entry.words.some((word) => word.startsWith(typed))) return 0.85
  if (entry.words.some((word) => hasTypo(typed, word))) return 0.7
  return 0
}

function scoreTitle(query, entry) {
  // spiderman for "Spider-Man", cyber punk for "Cyberpunk"
  const joinedAt = query.joined.length > 2 ? entry.starts.find((start) => entry.joined.startsWith(query.joined, start)) : undefined
  if (joinedAt !== undefined) {
    const endsWord = entry.starts.includes(joinedAt + query.joined.length) || joinedAt + query.joined.length === entry.joined.length
    return { score: endsWord ? 1 : 0.85, exact: true }
  }

  let total = 0
  let weights = 0
  let weakest = 1
  for (const typed of query.words) {
    const weight = FILLER_WORDS.has(typed) ? 0.2 : 1
    const score = scoreWord(typed, entry)
    total += score * weight
    weights += weight
    weakest = Math.min(weakest, score)
  }
  const score = total / weights
  const exact = weakest >= EXACT
  if (exact || !hasTypo(query.joined, entry.joined)) return { score, exact }
  const oneTypo = countTypos(query.joined, entry.joined, 1) === 1
  return { score: Math.max(score, oneTypo ? 0.9 : 0.7), exact }
}

// expects the most popular game first, equal matches keep that order
function createTitleSearch(games) {
  const entries = games.map((game, index) => {
    const words = toWords(game.title)
    return {
      game,
      words,
      joined: words.join(''),
      starts: words.map((_, i) => words.slice(0, i).join('').length),
      initials: words.map((word) => (/^\d/.test(word) ? word : word[0])).join(''),
      popularity: 0.2 * (1 - Math.log(index + 1) / Math.log(games.length + 1))
    }
  })

  return function search(text) {
    const words = toWords(text)
    if (!words.length) return []
    const query = { words, joined: words.join('') }

    return entries
      .map((entry) => {
        const { score, exact } = scoreTitle(query, entry)
        if (score < CLOSE) return null
        let rank = score + entry.popularity - Math.min(0.1, 0.02 * Math.abs(entry.words.length - words.length))
        if (entry.joined === query.joined) rank += 0.3
        else if (entry.joined.startsWith(query.joined) && entry.starts.includes(query.joined.length)) rank += 0.1
        return { game: entry.game, exact, rank }
      })
      .filter(Boolean)
      .sort((a, b) => b.exact - a.exact || b.rank - a.rank)
  }
}

module.exports = { createTitleSearch }
