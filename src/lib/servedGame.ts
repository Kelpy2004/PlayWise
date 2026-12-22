import type { GameRecord } from '../types/catalog'

let served: { requestedSlug: string; game: GameRecord } | null | undefined

// the game that came inside the html, so the first page needs no second request
export function getServedGame(slug?: string): GameRecord | null {
  if (served === undefined) {
    const text = document.getElementById('served-game')?.textContent
    served = text ? JSON.parse(text) : null
  }
  return served && served.requestedSlug === slug ? served.game : null
}
