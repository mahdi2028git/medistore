import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'

export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 if(getRequestURL(event).search)throw createError({statusCode:400})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const {results}=await db.prepare(`SELECT g.code,g.name,g.group_name,g.unit,g.active,g.saleable,
  EXISTS(SELECT 1 FROM saba_sepidar_goods_snapshot s WHERE s.code=g.code) AS snapshot
  FROM goods_master g ORDER BY g.code`).all()
 if(!results?.length)throw createError({statusCode:503})
 return {rows:plannerCatalog(results,sabaGoods,registrationSeed)}
})
