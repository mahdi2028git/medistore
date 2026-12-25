import {isSetComponent} from '../../shared/saba-production-settings.mjs'
import {tehranToday} from '../../shared/saba-survey.mjs'
import {workshopNominalCapacity} from '../../shared/saba-workshop-capacity-summary.mjs'
import {plannerCatalog} from '../saba/planner-catalog.mjs'
import {sabaGoods} from './saba-goods.js'
import {registrationSeed} from './registration-seed.js'
import {readProductDailyCapacity} from './saba-product-daily-capacity.js'
import {readNormalDay} from './saba-hourly-capacity.mjs'
export async function readWorkshopNominal(db,shop){
 const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_hourly_normal_day_v1','saba_hourly_scenario_v1')").all()
 const names=new Set(results.map(r=>r.name)),normal=names.has('saba_hourly_normal_day_v1')?await readNormalDay(db,shop):null
 let scenarios=[],partial=false
 if(names.has('saba_hourly_scenario_v1')){
  const {results:rows}=await db.prepare("SELECT s.code,s.unit,s.scenario,s.updated_at,g.name,g.group_name,g.unit AS master_unit,g.active,g.saleable FROM saba_hourly_scenario_v1 s JOIN goods_master g ON g.code=s.code WHERE s.shop=? AND g.active=1 ORDER BY s.code LIMIT 101").bind(shop).all()
  if(rows.length>100)partial=true
  else for(const row of rows){
   const g=plannerCatalog([{code:row.code,name:row.name,group_name:row.group_name,unit:row.master_unit,active:row.active,saleable:row.saleable}],sabaGoods,registrationSeed).find(g=>g.code===row.code&&String(g.shop)===shop&&g.basis===row.unit)
   if(!g||isSetComponent(shop,g.code))continue
   try{const x=JSON.parse(row.scenario);scenarios.push({...x,code:row.code,name:g.name,unit:row.unit,updatedAt:row.updated_at})}catch{partial=true}
  }
 }
 return {...workshopNominalCapacity(shop,normal?.minutes,scenarios),partial}
}
// Selected month retains its own model-rate view. Workshop daily cards always
// concern actual Tehran today, independently of the selected target month.
export async function readTargetDailyCapacity(db,shop,month,today=tehranToday()){
 const detail=await readProductDailyCapacity(db,shop,month,today).catch(()=>({asOf:null,records:[],error:true}))
 const current=month===today.slice(0,7)?detail:await readProductDailyCapacity(db,shop,today.slice(0,7),today).catch(()=>({records:[],error:true}))
 let nominal=await readWorkshopNominal(db,shop).catch(()=>({...workshopNominalCapacity(shop,null,[]),partial:true,error:true}))
 const observed=(code,unit)=>current.records?.find(r=>r.code===code&&r.unit===unit)
 const enrich=x=>{const r=observed(x.code,x.unit);return {...x,observedMean:r?.priorMean??null,observedDays:r?.priorObservedDays??0}}
 nominal={...nominal,scenarios:nominal.scenarios.map(enrich),conditionalExample:nominal.conditionalExample?enrich(nominal.conditionalExample):null}
 const w=current.workshopDaily
 return {...detail,workshopDaily:{date:today,working:w?.working??null,historical:w?.historical??[],actual:w?.actual??[],actualPartial:w?.actualPartial??false,available:!!w&&!current.truncated&&!current.error,partial:!!current.partial,nominal}}
}
