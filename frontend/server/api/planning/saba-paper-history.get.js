import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {readPaperHistory} from '../../utils/saba-paper-history.js'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),today=tehranToday()
 if(q.month!==undefined&&(typeof q.month!=='string'||solar(q.month+'/01')!==q.month+'/01'||q.month>today.slice(0,7)))throw createError({statusCode:400,statusMessage:'ماه معتبر نیست'})
 if(q.workshop!==undefined&&!scope.allowed.includes(q.workshop))throw createError({statusCode:403,statusMessage:'دسترسی این کارگاه مجاز نیست'})
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503})
 return readPaperHistory(db,scope,q)
})
