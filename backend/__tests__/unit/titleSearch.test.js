import { describe, expect, it } from 'vitest'

const { createTitleSearch } = require('../../utils/titleSearch')

// most popular first, like the catalogue
const titles = [
  'Grand Theft Auto V', 'Elden Ring', "Baldur's Gate III", 'The Witcher® 3: Wild Hunt', 'Cyberpunk 2077',
  'Red Dead Redemption 2', 'Call of Duty: Modern Warfare 2', "Marvel's Spider-Man Remastered", 'Counter-Strike 2',
  'Grand Theft Auto IV', 'Grand Theft Auto: San Andreas', 'Left 4 Dead 2', 'Minecraft', 'FIFA 17', 'Resident Evil 4',
  'Pokémon Legends', 'Final Fantasy X', 'Smash Legends', 'Elden Ring Nightreign', 'Stray', 'Constructor'
]
const search = createTitleSearch(titles.map((title) => ({ title })))
const best = (query) => search(query)[0]?.game.title

describe('title search', () => {
  it.each([
    ['gta 5', 'Grand Theft Auto V'],
    ['gta v', 'Grand Theft Auto V'],
    ['gta5', 'Grand Theft Auto V'],
    ['gta', 'Grand Theft Auto V'],
    ['gta san andreas', 'Grand Theft Auto: San Andreas'],
    ['rdr2', 'Red Dead Redemption 2'],
    ['l4d2', 'Left 4 Dead 2'],
    ['cod mw2', 'Call of Duty: Modern Warfare 2'],
    ['final fantasy 10', 'Final Fantasy X']
  ])('knows the short name or number in "%s"', (query, title) => {
    expect(best(query)).toBe(title)
  })

  it.each([
    ['baldurs gate 3', "Baldur's Gate III"],
    ['witcher 3', 'The Witcher® 3: Wild Hunt'],
    ['spiderman', "Marvel's Spider-Man Remastered"],
    ['cyber punk', 'Cyberpunk 2077'],
    ['pokemon', 'Pokémon Legends'],
    ['minecr', 'Minecraft'],
    ['constructor', 'Constructor']
  ])('ignores punctuation, accents and spacing in "%s"', (query, title) => {
    expect(best(query)).toBe(title)
    expect(search(query)[0].exact).toBe(true)
  })

  it.each([
    ['elden rign', 'Elden Ring'],
    ['eldenrign', 'Elden Ring'],
    ['minecarft', 'Minecraft'],
    ['resedent evl 4', 'Resident Evil 4'],
    ['counter srtike', 'Counter-Strike 2']
  ])('forgives the typo in "%s"', (query, title) => {
    expect(best(query)).toBe(title)
    expect(search(query)[0].exact).toBe(false)
  })

  it('forgives a typo in a three letter word, without matching every title that has the other word', () => {
    const hits = createTitleSearch(['Red Faction', 'Red Dead Redemption 2', 'God of War', 'God Eater'].map((title) => ({ title })))
    const found = (query) => hits(query).map((hit) => [hit.game.title, hit.exact])
    expect(found('red ded')).toEqual([['Red Dead Redemption 2', false]])
    expect(found('god of wra')).toEqual([['God of War', false]])
  })

  it('puts the title that is one typo away above longer ones with similar words', () => {
    const hits = createTitleSearch(['The Sims 4: City Living', 'SimCity', 'Dark Souls: Remastered', 'Dark Pals', 'Dark Souls'].map((title) => ({ title })))
    const found = (query) => hits(query).map((hit) => hit.game.title)
    expect(found('sim cty')).toEqual(['SimCity', 'The Sims 4: City Living'])
    expect(found('dark sols')).toEqual(['Dark Souls', 'Dark Souls: Remastered', 'Dark Pals'])
  })

  it('prefers a known short name over words that start the same', () => {
    const hits = createTitleSearch(['Call of Duty', 'Codenames', 'Metal Slug Tactics', 'Grand Theft Auto V'].map((title) => ({ title })))
    expect(hits('cod')[0].game.title).toBe('Call of Duty')
    expect(hits('gta').map((hit) => hit.game.title)).toEqual(['Grand Theft Auto V'])
  })

  it('puts the game itself above its sequels and spin-offs', () => {
    expect(search('elden ring').map((hit) => hit.game.title)).toEqual(['Elden Ring', 'Elden Ring Nightreign'])
  })

  it('does not call it a match when the number is a different one', () => {
    expect(search('fifa 23').some((hit) => hit.exact)).toBe(false)
  })

  it('finds nothing for noise', () => {
    expect(search('qqqq zzzz')).toEqual([])
    expect(search('  !! ')).toEqual([])
  })
})
