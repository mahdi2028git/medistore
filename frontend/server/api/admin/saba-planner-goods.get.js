import {requireSabaPlanningManager as requireCatalogAdmin} from '../../utils/saba-internal-access.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'

export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 if(getRequestURL(event).search)throw createError({statusCode:400})
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503})
 const results=await readPlannerGoods(db)
 if(!results?.length)throw createError({statusCode:503})
 return {rows:plannerCatalog(results,sabaGoods,registrationSeed)}
})
