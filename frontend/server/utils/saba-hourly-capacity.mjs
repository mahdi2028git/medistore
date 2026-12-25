import {plannerCatalog} from '../saba/planner-catalog.mjs'
import {registrationSeed} from './registration-seed.js'
import {sabaGoods} from './saba-goods.js'
import {solar,tehranToday} from '../../shared/saba-survey.mjs'
import {previousMonths} from '../../shared/saba-order-plan.mjs'
import {hourlyScope,receiptDaySummary,observedHourlyRates,parallelTiming} from '../../shared/saba-hourly-capacity.mjs'
const stageSql={cut:"final_equivalent=0 AND center_code IN ('1002','1007','1010')",intermediate:"final_equivalent=0 AND center_code='1011'",finished:"final_equivalent=1"}
export async function readHourlyEvidence(db,{shop,month,code,unit,stage}){
 if(!hourlyScope(shop,month,code,unit,stage))return null
 const prior=previousMonths(month,3),start=prior.slice().sort()[0]+'/01',end=month+'/01'
 const {results}=await db.prepare("SELECT receipt_date AS date,SUM(receipt_quantity) AS quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<? AND product_code=? AND display_unit=? AND "+stageSql[stage]+" GROUP BY receipt_date ORDER BY receipt_date LIMIT 100").bind(shop,start,end,code,unit).all()
 const summary=receiptDaySummary(results||[],month)
 const {results:observations}=await db.prepare("SELECT date,quantity,minutes,source FROM saba_hourly_observation_v1 WHERE shop=? AND code=? AND unit=? AND stage=? AND date>=? AND date<? ORDER BY date LIMIT 100").bind(shop,code,unit,stage,start,end).all()
 const matched=observedHourlyRates(summary.rows,observations||[])
 return {summary,observations:observations||[],matched}
}
export async function readHourlyCustomerEstimate(db,shop,month,code,unit,quantity){
 try{const x=await readHourlyEvidence(db,{shop,month,code,unit,stage:'finished'})
 if(!x||!x.matched.rate||x.matched.mismatched)return null
 return {hours:Math.ceil(quantity/x.matched.rate*60)/60,sampleDays:x.matched.matched,method:'historical-matched-productive-minutes'}
 }catch{return null}
}
export async function saveHourlyObservation(db,scope,body){
 if(!hourlyScope(scope.shop,scope.month,scope.code,scope.unit,scope.stage)||body.confirmed!==true||typeof body.date!=='string'||solar(body.date)!==body.date||body.date>tehranToday()||!Number.isSafeInteger(body.minutes)||body.minutes<1||body.minutes>1440||typeof body.source!=='string'||body.source.trim().length<3||body.source.length>240||!Number.isSafeInteger(body.quantity)||body.quantity<=0)return false
 const evidence=await readHourlyEvidence(db,scope),row=evidence?.summary.rows.find(r=>r.date===body.date)
 if(!row||row.quantity!==body.quantity)return false
 // Compare to receipt quantity again in one statement, so a corrected source
 // cannot silently retain an obsolete observation.
 const result=await db.prepare("INSERT INTO saba_hourly_observation_v1(shop,code,unit,stage,date,quantity,minutes,source,updated_at) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT SUM(receipt_quantity) FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date=? AND product_code=? AND display_unit=? AND "+stageSql[scope.stage]+")=? ON CONFLICT(shop,code,unit,stage,date) DO UPDATE SET quantity=excluded.quantity,minutes=excluded.minutes,source=excluded.source,updated_at=excluded.updated_at").bind(scope.shop,scope.code,scope.unit,scope.stage,body.date,row.quantity,body.minutes,body.source.trim(),Date.now(),scope.shop,body.date,scope.code,scope.unit,row.quantity).run()
 return result?.meta?.changes===1
}
export async function saveHourlyScenario(db,scope,body){
 if(!hourlyScope(scope.shop,scope.month,scope.code,scope.unit,scope.stage)||body.confirmed!==true||typeof body.source!=='string'||body.source.trim().length<3||body.source.length>240||!parallelTiming({quantity:1,stages:body.stages,readyCut:body.readyCut,efficiency:body.efficiency})||!(body.efficiency===null||typeof body.efficiency==='number'&&Number.isFinite(body.efficiency)&&body.efficiency>0&&body.efficiency<=100))return false
 const good=await db.prepare("SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code=? AND active=1").bind(scope.code).first()
 if(!good||!plannerCatalog([good],sabaGoods,registrationSeed).some(g=>g.code===scope.code&&String(g.shop)===scope.shop&&g.basis===scope.unit&&g.kind==='محصول تولیدی'))return false
 const scenario={readyCut:body.readyCut,efficiency:body.efficiency,stages:body.stages.map(s=>({stage:s.stage,seconds:s.seconds,resources:s.resources}))}
 const result=await db.prepare("INSERT INTO saba_hourly_scenario_v1(shop,code,unit,scenario,source,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(shop,code,unit) DO UPDATE SET scenario=excluded.scenario,source=excluded.source,updated_at=excluded.updated_at").bind(scope.shop,scope.code,scope.unit,JSON.stringify(scenario),body.source.trim(),Date.now()).run()
 return result?.meta?.changes===1
}

export async function readNormalDay(db,shop){
 if(!['1','2'].includes(shop))return null
 const row=await db.prepare("SELECT minutes,source,updated_at AS updatedAt FROM saba_hourly_normal_day_v1 WHERE shop=?").bind(shop).first()
 return row&&Number.isSafeInteger(row.minutes)&&row.minutes>0&&row.minutes<=1440?row:null
}
export async function saveNormalDay(db,shop,body){
 if(!['1','2'].includes(shop)||body.confirmed!==true||!Number.isSafeInteger(body.minutes)||body.minutes<1||body.minutes>1440||typeof body.source!=='string'||body.source.trim().length<3||body.source.length>240)return false
 const r=await db.prepare("INSERT INTO saba_hourly_normal_day_v1(shop,minutes,source,updated_at) VALUES(?,?,?,?) ON CONFLICT(shop) DO UPDATE SET minutes=excluded.minutes,source=excluded.source,updated_at=excluded.updated_at").bind(shop,body.minutes,body.source.trim(),Date.now()).run()
 return r?.meta?.changes===1
}
