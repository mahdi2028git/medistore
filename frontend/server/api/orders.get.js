import {customerProduct} from '../utils/catalog-control'
export default defineEventHandler(async event => {
 setHeader(event,'Cache-Control','private, no-store')
 const user=await currentUser(event)
 if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد حساب شوید'})
 const db=getDB(event)
 const r=await db.batch([
  db.prepare('SELECT o.id,o.status,o.created_at,q.amount_rial AS quote_amount_rial,CASE WHEN q.expires_at>CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS quote_active FROM orders o LEFT JOIN order_quotes q ON q.order_id=o.id AND o.status=\'approved\' WHERE o.user_id=? ORDER BY o.created_at DESC,o.id DESC LIMIT 100').bind(user.id),
  db.prepare('SELECT oi.order_id,p.name,oi.quantity FROM order_items oi JOIN products p ON p.id=oi.product_id JOIN orders o ON o.id=oi.order_id WHERE o.user_id=? AND o.id IN (SELECT id FROM orders WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100)').bind(user.id,user.id)
 ])
 const byOrder=new Map()
 for(const i of r[1].results){if(!byOrder.has(i.order_id))byOrder.set(i.order_id,[]);byOrder.get(i.order_id).push({name:customerProduct({name:i.name}).name,quantity:i.quantity})}
 return r[0].results.map(o=>({...o,items:byOrder.get(o.id)||[]}))
})
