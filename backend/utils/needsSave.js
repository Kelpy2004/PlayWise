const { isDeepStrictEqual } = require('node:util')

// rewriting identical rows every few minutes filled the 500 MB database with dead space
function needsSave(savedRow, fields) {
  if (!savedRow) return true

  // through json, dates and json columns compare the same on both sides and undefined fields drop out
  const saved = JSON.parse(JSON.stringify(savedRow))
  const wanted = JSON.parse(JSON.stringify(fields))
  return Object.keys(wanted).some((key) => !isDeepStrictEqual(saved[key], wanted[key]))
}

module.exports = { needsSave }
