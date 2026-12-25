import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop,scopedCalendar} from '../../../shared/saba-internal-access.mjs'
import {publicCalendarSnapshot} from '../../../shared/saba-public-calendar-snapshot.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event)
 const workshop=scopedWorkshop(scope,getQuery(event).workshop)
 if(!workshop)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 return {...scope,workshop,snapshot:scopedCalendar(publicCalendarSnapshot,scope)}
})
