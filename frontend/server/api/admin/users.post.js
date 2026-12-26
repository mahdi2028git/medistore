import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {getDB} from '../../utils/db'
import {listOwnerAccounts} from '../../utils/owner-user-directory.mjs'
export default defineEventHandler(async event=>{
 // POST keeps the entered contact out of URL histories/logs. This endpoint is read-only.
 await requireCatalogAdmin(event,true)
 const body=await readBody(event)
 if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.q!=='string'||body.q.length>160)throw createError({statusCode:400,message:'جستجو معتبر نیست.'})
 return listOwnerAccounts(getDB(event),body)
})
