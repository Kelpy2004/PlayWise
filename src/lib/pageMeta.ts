// the build writes these into each page's own html, and the pages use them too
export const PAGE_META = {
  '/': {
    title: 'PlayWise | Decide Before You Download',
    description: 'One dashboard for every game deal, live tournament, and price drop across Steam, Epic, Xbox, and Ubisoft.'
  },
  '/games': {
    title: 'All Games | PlayWise',
    description: 'Search and filter PC games by genre, store and platform, then compare prices and reviews before you download.'
  },
  '/deals': {
    title: 'Game Deals and Free Games | PlayWise',
    description: 'Current discounts and free games from the major PC stores, sorted by how much you save.'
  },
  '/tournaments': {
    title: 'Live and Upcoming Tournaments | PlayWise',
    description: 'Live and upcoming gaming tournaments, with dates, prize pools and links to register or watch.'
  },
  '/news': {
    title: 'Gaming News | Steam, Xbox, NVIDIA, Epic, Ubisoft & EA | PlayWise',
    description: 'Latest gaming news, patch notes, free games, and updates from Steam, Xbox, NVIDIA, Epic Games, Ubisoft, and EA, all in one feed.'
  },
  '/open-source': {
    title: 'Free & Open-Source Games | PlayWise',
    description: 'Browse free and open-source games with PlayWise ratings and curated picks.'
  },
  '/developers': {
    title: 'API for Developers | PlayWise',
    description: 'Free, read-only API for game search, prices, deals, tournaments and news. Try each call in the browser.'
  },
  '/privacy': {
    title: 'Privacy | PlayWise',
    description: 'What PlayWise stores about you, why, and which services handle it.'
  },
  '/terms': {
    title: 'Terms | PlayWise',
    description: 'What to expect from PlayWise, and what it asks of you.'
  },
  '/cookies': {
    title: 'Cookie Policy | PlayWise',
    description: 'PlayWise sets no cookies. This page lists what it saves in your browser.'
  }
}

export type PagePath = keyof typeof PAGE_META
