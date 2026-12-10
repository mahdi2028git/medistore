import {requireCatalogAdmin} from '../../utils/catalog-admin'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 const b=await readBody(event)
 if(!b||typeof b.id!=='string'||!/^[a-f0-9-]{36}$/i.test(b.id)||!['approved','cancelled'].includes(b.status))throw createError({statusCode:400,statusMessage:'درخواست نامعتبر'})
 const db=getDB(event)
 const r=await db.prepare("UPDATE orders SET status=? WHERE id=? AND status='pending'").bind(b.status,b.id).run()
 if(r.meta.changes!==1)throw createError({statusCode:409,statusMessage:'سفارش یافت نشد یا قبلاً بررسی شده است'})
 return {id:b.id,status:b.status}
})
