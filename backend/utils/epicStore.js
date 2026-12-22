function epicStoreUrl(item) {
  const slug = (item?.productSlug || item?.urlSlug || item?.catalogNs?.mappings?.[0]?.pageSlug || '').split('/')[0]
  // epic sends the text "[]" as the slug of a mystery game
  if (!slug || slug === '[]') return 'https://store.epicgames.com/en-US/free-games'
  return `https://store.epicgames.com/en-US/p/${slug}`
}

module.exports = { epicStoreUrl }
