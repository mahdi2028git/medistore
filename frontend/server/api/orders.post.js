import {readCatalog,publicCatalog} from '../utils/catalog-control'
import {validRequestKey,orderRequestId,findExistingOrder} from '../utils/order-request.js'
export default defineEventHandler(async event=>{
 const user=await currentUser(event)
 if(!user)throw createError({statusCode:401,statusMessage:'ابتدا وارد شوید'})
 const body=await readBody(event),items=body?.items
 if(!Array.isArray(items)||items.length<1||items.length>50||items.some(x=>!x||!Number.isInteger(x.product_id)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>1000)||new Set(items.map(x=>x.product_id)).size!==items.length)throw createError({statusCode:400,statusMessage:'اقلام نامعتبر'})
 const key=body?.request_key;if(!validRequestKey(key))throw createError({statusCode:400,statusMessage:'صفحه را تازه کنید و دوباره درخواست دهید'})
 const db=getDB(event),id=await orderRequestId(user.id,key)
 const replay=async()=>{const r=await findExistingOrder(db,id,user.id,items);if(r?.conflict)throw createError({statusCode:409,statusMessage:'شناسه درخواست با اقلام دیگری ثبت شده است'});return r}
 const previous=await replay();if(previous)return previous;
 const catalog=new Map(publicCatalog(await readCatalog(getDB(event))).filter(p=>p.orderable).map(p=>[p.id,p]))
 if(items.some(x=>!catalog.has(x.product_id)))throw createError({statusCode:400,statusMessage:'کالا در فهرست فروش فعال نیست'})
 const queries=[db.prepare("INSERT INTO orders(id,user_id,status) VALUES(?,?,'pending')").bind(id,user.id)]
 for(const x of items){const p=catalog.get(x.product_id);queries.push(db.prepare('INSERT INTO products(id,name,price_rial) VALUES(?,?,NULL) ON CONFLICT(id) DO NOTHING').bind(p.id,p.name),db.prepare('INSERT INTO order_items(order_id,product_id,quantity) VALUES(?,?,?)').bind(id,p.id,x.quantity))}
 try{await db.batch(queries)}catch(e){const previous=await replay();if(previous)return previous;throw e}
 setResponseStatus(event,201);return {id,status:'pending'}
})
