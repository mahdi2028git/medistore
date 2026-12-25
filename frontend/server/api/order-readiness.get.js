import {storefrontReadiness,pendingReadiness} from '../utils/saba-storefront-demand.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 const user=await currentUser(event)
 if(user?.role!=='customer')throw createError({statusCode:401,statusMessage:'ابتدا وارد حساب مشتری شوید'})
 const id=getQuery(event).id
 if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(id))throw createError({statusCode:400,statusMessage:'شناسه سفارش نامعتبر'})
 const db=getDB(event)
 // A failed capacity calculation must not conceal a failed ownership check.
 const owner=await db.prepare("SELECT id FROM orders WHERE id=? AND user_id=?").bind(id,user.id).first()
 if(!owner)throw createError({statusCode:404,statusMessage:'سفارش یافت نشد'})
 const result=await storefrontReadiness(db,user.id,id).catch(()=>pendingReadiness())
 if(!result)throw createError({statusCode:404,statusMessage:'سفارش یافت نشد'})
 return result
})
