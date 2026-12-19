import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog} from '../../utils/catalog-control'
import {sabaReport} from '../../inventory/read.mjs'

export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 if(getRequestURL(event).search)throw createError({statusCode:400})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 try{
  const catalog=await readCatalog(db)
  const {results}=await db.prepare('SELECT product_id,quantity,updated_at FROM livo_stock').all()
  return sabaReport(catalog,results)
 }catch{throw createError({statusCode:503})}
})
