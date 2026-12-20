import { requireLivo } from '../../utils/livo-auth'

function numberParam(value, fallback, maximum) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value) || Number(value) > maximum) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid pagination' })
  }
  return Number(value)
}

export default defineEventHandler(async (event) => {
  const db = getDB(event)
  await requireLivo(event, db)
  const query = getQuery(event)
  const page = numberParam(query.page, 1, 1000000)
  const perPage = numberParam(query.per_page, 20, 100)
  const result = await db.prepare(`WITH page AS (
      SELECT id,status,created_at FROM orders
      ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?
    )
    SELECT page.id,page.status,page.created_at,oi.product_id,oi.quantity FROM page
    LEFT JOIN order_items oi ON oi.order_id=page.id
    ORDER BY page.created_at DESC,page.id DESC,oi.product_id`)
    .bind(perPage+1,(page-1)*perPage).all()
  const groups = new Map()
  for (const row of result.results) {
    if (!groups.has(row.id)) groups.set(row.id, {id:row.id,status:row.status,created_at:row.created_at,items:[]})
    if (row.product_id != null) groups.get(row.id).items.push({product_id:String(row.product_id),quantity:row.quantity})
  }
  return {items:[...groups.values()].slice(0,perPage),next_cursor:groups.size>perPage?String(page+1):null}
})
