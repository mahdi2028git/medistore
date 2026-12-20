import { readCatalog, publicCatalog } from '../../utils/catalog-control'

import { livoAuthorized } from '../../utils/livo-auth'

const origin = 'https://meditoos.ir'

function positiveInteger(value, fallback, max) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value) || Number(value) > max) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid pagination' })
  }
  return Number(value)
}

function asLivo(product, stock) {
  return {
    id: String(product.id),
    name: product.name,
    type: 'simple',
    status: 'publish',
    stock_status: stock === undefined ? null : stock > 0 ? 'instock' : 'outofstock',
    manage_stock: stock !== undefined,
    ...(stock === undefined ? {} : { stock_quantity: stock }),
    description: product.description || product.specs.map(({ label, value }) => `${label}: ${value}`).join('، '),
    category: product.group,
    images: [],
    variants: [],
    source_url: `${origin}/products/${product.id}`,
  }
}

export default defineEventHandler(async (event) => {
  const path = (getRouterParam(event, 'path') || '').replace(/\/$/, '')
  const match = /^products(?:\/([1-9][0-9]*)(?:\/variations\/([1-9][0-9]*))?)?$/.exec(path)
  if (!match || match[2]) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const query = getQuery(event)
  const page = match[1] ? 1 : positiveInteger(query.page, 1, 1000000)
  const perPage = match[1] ? 20 : positiveInteger(query.per_page, 20, 100)
  const db = getDB(event)
  const products = publicCatalog(await readCatalog(db)).sort((a, b) => a.id - b.id)
  const authorized = await livoAuthorized(event, db)
  const quantities = authorized ? new Map((await db.prepare('SELECT product_id,quantity FROM livo_stock').all()).results.map(row => [Number(row.product_id), row.quantity])) : new Map()
  const pack = p => asLivo(p, quantities.get(p.id))
  setHeader(event, 'Vary', 'Authorization, X-API-Key, X-Access-Token')
  setHeader(event, 'Cache-Control', 'private, no-store')

  if (match[1]) {
    const product = products.find((candidate) => String(candidate.id) === match[1])
    if (!product) throw createError({ statusCode: 404, statusMessage: 'Product not found' })
    return pack(product)
  }

  const offset = (page - 1) * perPage
  return {
    items: products.slice(offset, offset + perPage).map(pack),
    next_cursor: offset + perPage < products.length ? String(page + 1) : null,
  }
})
