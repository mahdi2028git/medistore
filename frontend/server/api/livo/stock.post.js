import { readCatalog, publicCatalog } from '../../utils/catalog-control'
import { requireLivo } from '../../utils/livo-auth'

const invalid = () => createError({ statusCode: 400, statusMessage: 'Invalid stock update' })
const itemId = value => {
  const str = typeof value === 'string' || Number.isSafeInteger(value) ? String(value) : ''
  if (!/^[1-9][0-9]{0,14}$/.test(str)) throw invalid()
  return str
}

export default defineEventHandler(async (event) => {
  const db = getDB(event)
  await requireLivo(event, db)
  const contentType = getHeader(event, 'content-type') || ''
  if (!/^application\/json(?:;|$)/i.test(contentType)) throw createError({ statusCode: 415, statusMessage: 'Expected JSON' })
  const raw = await readRawBody(event)
  if (typeof raw !== 'string' || raw.length > 20000) throw invalid()
  let body
  try { body = JSON.parse(raw) } catch { throw invalid() }
  const key = body?.request_id
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(key) || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) throw invalid()
  const items = body.items.map((row) => {
    const id = itemId(row?.id)
    const productId = row?.product_id === undefined ? id : itemId(row.product_id)
    if (productId !== id || !Number.isSafeInteger(row?.stock_quantity) || row.stock_quantity < 0 || row.stock_quantity > 1000000000) throw invalid()
    return { id, stock_quantity: row.stock_quantity }
  }).sort((a, b) => Number(a.id) - Number(b.id))
  if (new Set(items.map(item => item.id)).size !== items.length) throw invalid()
  const payload = JSON.stringify(items)
  const reply = (previous) => {
    if (previous.payload !== payload) throw createError({ statusCode: 409, statusMessage: 'Request ID already used' })
    return { items: items.map(item => ({ ...item, status: 'success' })) }
  }
  const prior = await db.prepare('SELECT payload FROM livo_stock_requests WHERE request_id=?').bind(key).first()
  if (prior) return reply(prior)
  const eligible = new Set(publicCatalog(await readCatalog(db)).filter(p => p.orderable).map(p => String(p.id)))
  if (items.some(item => !eligible.has(item.id))) throw createError({ statusCode: 404, statusMessage: 'Product not found' })
  const nonce = crypto.randomUUID()
  const batch = [db.prepare('INSERT OR IGNORE INTO livo_stock_requests(request_id,payload,nonce) VALUES(?,?,?)').bind(key,payload,nonce)]
  for (const item of items) {
    batch.push(db.prepare(`INSERT INTO livo_stock(product_id,quantity,updated_at)
      SELECT ?,?,CURRENT_TIMESTAMP FROM livo_stock_requests WHERE request_id=? AND nonce=?
      ON CONFLICT(product_id) DO UPDATE SET quantity=excluded.quantity,updated_at=excluded.updated_at`)
      .bind(Number(item.id),item.stock_quantity,key,nonce))
  }
  batch.push(db.prepare('SELECT payload FROM livo_stock_requests WHERE request_id=?').bind(key))
  const result = await db.batch(batch)
  return reply(result.at(-1).results[0])
})
