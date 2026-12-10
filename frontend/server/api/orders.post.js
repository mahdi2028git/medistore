import {sabaGoods} from '../utils/saba-goods'
import {registeredCatalog} from '../utils/registered-catalog'
export default defineEventHandler(async event=>{
 const user=await currentUser(event)
 if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد شوید'})
 const body=await readBody(event),items=body?.items
 if(!Array.isArray(items)||items.length<1||items.length>50||items.some(x=>!x||!Number.isInteger(x.product_id)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>1000)||new Set(items.map(x=>x.product_id)).size!==items.length)throw createError({statusCode:400,statusMessage:'اقلام نامعتبر'})
 const catalog=new Map([...sabaGoods,...registeredCatalog].filter(p=>p.orderable).map(p=>[p.id,p]))
 if(items.some(x=>!catalog.has(x.product_id)))throw createError({statusCode:400,statusMessage:'کالا در فهرست فروش فعال نیست'})
 const db=getDB(event),id=crypto.randomUUID()
 const queries=[db.prepare("INSERT INTO orders(id,user_id,status) VALUES(?,?,'pending')").bind(id,user.id)]
 for(const x of items){const p=catalog.get(x.product_id);queries.push(db.prepare('INSERT INTO products(id,name,price_rial) VALUES(?,?,NULL) ON CONFLICT(id) DO UPDATE SET name=excluded.name').bind(p.id,p.name),db.prepare('INSERT INTO order_items(order_id,product_id,quantity) VALUES(?,?,?)').bind(id,p.id,x.quantity))}
 await db.batch(queries);setResponseStatus(event,201);return {id,status:'pending'}
})
