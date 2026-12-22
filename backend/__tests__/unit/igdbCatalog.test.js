const { transformIgdbGame } = require('../../utils/igdbCatalog')

const twitch = { url: 'https://www.twitch.tv/directory/game/Hollow%20Knight', type: 6 }

describe('transformIgdbGame stores', () => {
  const storesFor = (publisher) =>
    transformIgdbGame({ name: 'x', slug: 'x', involved_companies: [{ publisher: true, company: { name: publisher } }] }).stores

  it('matches publishers by whole words', () => {
    expect(storesFor('EA Games')).toEqual(['EA'])
    expect(storesFor('Electronic Arts')).toEqual(['EA'])
    expect(storesFor('Ubisoft Montreal')).toEqual(['Ubisoft Store'])
    expect(storesFor('Team Cherry')).toEqual([])
  })
})

describe('transformIgdbGame links', () => {
  it('reads store links and the official site from the website type', () => {
    const game = transformIgdbGame({
      name: 'Hollow Knight',
      slug: 'hollow-knight',
      websites: [
        twitch,
        { url: 'https://www.gog.com/game/hollow_knight', type: 17 },
        { url: 'https://store.steampowered.com/app/367520', type: 13 },
        { url: 'https://hollowknight.com/', type: 1 }
      ]
    })

    expect(game.officialSite).toBe('https://hollowknight.com/')
    expect(game.stores).toEqual(['Steam'])
    expect(game.storeLinks.map((link) => link.label)).toEqual(['GOG', 'Steam', 'Official site'])
  })

  it('does not call another page the official site', () => {
    expect(transformIgdbGame({ name: 'Hollow Knight', slug: 'hollow-knight', websites: [twitch] }).officialSite).toBeNull()
  })
})
