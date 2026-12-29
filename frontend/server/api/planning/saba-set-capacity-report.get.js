import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {solar,tehranToday,monthDates} from '../../../shared/saba-survey.mjs'
import {previousMonths} from '../../../shared/saba-order-plan.mjs'
import {setCapacityEvidence,setGoalPeriods} from '../../../shared/saba-set-capacity-report.mjs'
import {readManualProductionTargets} from '../../utils/saba-product-targets.js'
import {readUrgentMonth} from '../../utils/saba-urgent-targets.js'
import {readNormalDay} from '../../utils/saba-hourly-capacity.mjs'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {storefrontMonthDemand} from '../../utils/saba-storefront-demand.mjs'
import {readCapacityCatalog,readCapacityProduct} from '../../utils/saba-capacity-catalog.js'
import {parallelTiming} from '../../../shared/saba-hourly-capacity.mjs'
export default defineEventHandler(async event=>{
 const access=await requireSabaPlanningManager(event)
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503})
 const query=getQuery(event),today=tehranToday(),month=query.month??today.slice(0,7)
 if(typeof month!=='string'||month.length!==7||solar(month+'/01')!==month+'/01'||month>today.slice(0,7))throw createError({statusCode:400,statusMessage:'ماه معتبر جاری یا گذشته لازم است.'})
 if(query.catalog==='1')return {products:await readCapacityCatalog(db,access.allowed)}
 const scope=await readCapacityProduct(db,query,access.allowed)
 if(!scope)throw createError({statusCode:400,statusMessage:'کالا یا واحد این کارگاه معتبر نیست.'})
 const {shop,code,unit}=scope,last=monthDates(month+'/01').at(-1),end=last<today?last:today,start=previousMonths(month,3).at(-1)+'/01'
 const stageWhere=scope.component?"final_equivalent=0 AND center_code='1005'":"final_equivalent=1"
 const {results}=await db.prepare("SELECT receipt_date AS date,MAX(source_as_of) AS sourceAsOf,SUM(receipt_quantity) AS quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND product_code=? AND display_unit=? AND "+stageWhere+" AND receipt_date>=? AND receipt_date<=? GROUP BY receipt_date ORDER BY receipt_date LIMIT 124").bind(shop,code,unit,start,end).all()
 if(!results||results.length>=124)throw createError({statusCode:503})
 const closed=(await savedProductionPlan(db,month,shop))?.plan?.closed??[]
 const evidence=setCapacityEvidence(results,today,month,closed)
 const normal=(await readNormalDay(db,shop).catch(()=>null))?.minutes??null
 let scenario=null
 try{const row=await db.prepare("SELECT scenario FROM saba_hourly_scenario_v1 WHERE shop=? AND code=? AND unit=?").bind(shop,code,unit).first();if(row){const s=JSON.parse(row.scenario);if(parallelTiming({...s,quantity:1}))scenario=s}}catch{}
 const base=(await readManualProductionTargets(db,shop,month)).rows.find(r=>r.code===code&&r.unit===unit)?.quantity??null
 const special=(await readUrgentMonth(db,shop,month)).filter(r=>r.code===code&&r.unit===unit).map(({date,quantity,covered,category,priority})=>({code,unit,date,quantity,covered,category,priority}))
 let confirmed=null
 try{const r=await db.prepare("SELECT COALESCE(SUM(quantity),0) AS quantity FROM saba_commercial_demand_v1 WHERE shop=? AND product_code=? AND unit=? AND due_date>=? AND due_date<=?").bind(shop,code,unit,month+'/01',last).first();confirmed=Number.isSafeInteger(r?.quantity)?r.quantity:null}catch{}
 let storefront=null
 try{const r=await storefrontMonthDemand(db,shop,month,confirmed===null?[]:[{code,unit,name:scope.name,quantity:confirmed}]);if(r.known&&!r.unmatched)storefront=r.combined.find(x=>x.code===code&&x.unit===unit)?.storefront??0}catch{}
 return {today,month,scope,evidence,normalMinutes:normal,scenario,goals:setGoalPeriods({month,today,closed,base,special,evidence,confirmed,storefront})}
})
