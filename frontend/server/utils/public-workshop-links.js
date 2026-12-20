export function publicWorkshopLink(workshop, url) {
  if (workshop !== 1 && workshop !== 2) return null
  if (typeof url !== 'string' || !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec#workshop=[12]&key=[A-Za-z0-9_-]{24,128}$/.test(url)) return null
  return new URLSearchParams(new URL(url).hash.slice(1)).get('workshop') === String(workshop) ? url : null
}

export async function publicWorkshopLinks(db) {
  if (!db) return []
  try {
    const {results = []} = await db.prepare('SELECT workshop, url FROM saba_public_workshop_links ORDER BY workshop').all()
    const links = results.map(row => ({workshop: row.workshop, url: publicWorkshopLink(row.workshop, row.url)}))
    return links.length === 2 && links[0].workshop === 1 && links[1].workshop === 2 && links.every(link => link.url) ? links : []
  } catch {
    return []
  }
}
