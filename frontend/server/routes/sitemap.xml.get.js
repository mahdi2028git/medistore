import { readCatalog, publicCatalog } from '../utils/catalog-control'
import { getDB } from '../utils/db'
const origin = 'https://meditoos.ir'
export default defineEventHandler(async event => {
  const products = publicCatalog(await readCatalog(getDB(event)))
  const ids = [...new Set(products.map(product => String(product.id)).filter(id => /^[1-9][0-9]*$/.test(id)))].sort()
  const urls = [origin + '/', ...['/about','/services','/contact-us'].map(path => origin + path), ...ids.map(id => origin + '/products/' + id)]
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(url => '  <url><loc>' + url + '</loc></url>').join('\n') + '\n</urlset>\n'
})
