import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop,scopedCalendar} from '../../../shared/saba-internal-access.mjs'
import {augmentScopedCalendar} from '../../../shared/saba-scoped-calendar-delta.mjs'
import {publicCalendarSnapshot} from '../../../shared/saba-public-calendar-snapshot.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event)
 const workshop=scopedWorkshop(scope,getQuery(event).workshop)
 if(!workshop)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 // Lightweight layout navigation request; never sends history or a private calendar.
 if(getQuery(event).access==='1')return {...scope,workshop}
 const base=scopedCalendar(publicCalendarSnapshot,scope),db=event.context.cloudflare?.env?.DB
 let snapshot=base
 if(db){try{const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_sepidar_daily_receipts'").first();if(exists){const slots=scope.allowed.map(()=>'?').join(','),deltas=(await db.prepare("SELECT workshop,receipt_date AS date,display_unit AS unit,source_as_of AS sourceAsOf,CASE WHEN center_code IN ('1002','1007','1010') THEN 'cut' WHEN final_equivalent=1 AND display_unit='ست' THEN 'set' WHEN final_equivalent=1 AND workshop='1' AND center_code='1005' AND display_unit='عدد' THEN 'intermediate' WHEN final_equivalent=1 THEN 'finished' WHEN center_code='1011' THEN 'intermediate' ELSE 'other' END AS stage,SUM(receipt_quantity) AS quantity FROM saba_sepidar_daily_receipts WHERE workshop IN ("+slots+") AND source_as_of>? GROUP BY workshop,receipt_date,display_unit,source_as_of,stage").bind(...scope.allowed,base.asOf).all()).results;if(deltas.length){const counts=(await db.prepare("SELECT workshop,substr(receipt_date,1,7) AS month,count(DISTINCT product_code) AS producedModels FROM saba_sepidar_daily_receipts WHERE workshop IN ("+slots+") AND receipt_quantity>0 GROUP BY workshop,substr(receipt_date,1,7)").bind(...scope.allowed).all()).results;snapshot=augmentScopedCalendar(base,scope,deltas,counts)}}}catch{/* Keep the previously verified scope snapshot, never expose other workshops. */}}
 return {...scope,workshop,snapshot}
})
