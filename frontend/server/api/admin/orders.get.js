import {currentImedAdmin} from '../../utils/imed-integration'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 if(!(await currentImedAdmin(event)))throw createError({statusCode:403,statusMessage:'دسترسی مدیر لازم است'})
 const db=getDB(event)
 const result=await db.batch([
  db.prepare('SELECT orders.id,orders.status,orders.created_at,users.name,users.email FROM orders JOIN users ON users.id=orders.user_id ORDER BY orders.created_at DESC LIMIT 100'),
  db.prepare('SELECT oi.order_id,oi.product_id,p.name,oi.quantity FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id IN (SELECT id FROM orders ORDER BY created_at DESC LIMIT 100)'),
  db.prepare('SELECT status,COUNT(*) n FROM orders GROUP BY status'),
  db.prepare("SELECT COUNT(*) n FROM users WHERE role='customer'")
 ])
 const byOrder=new Map()
 for(const item of result[1].results){if(!byOrder.has(item.order_id))byOrder.set(item.order_id,[]);byOrder.get(item.order_id).push(item)}
 return {orders:result[0].results.map(o=>({...o,items:byOrder.get(o.id)||[]})),counts:result[2].results,customers:result[3].results[0]?.n||0}
})
