import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {receiptDaySummary,observedHourlyRates,hypotheticalHours,parallelTiming} from '../shared/saba-hourly-capacity.mjs'
import {readHourlyEvidence,saveHourlyObservation,readHourlyCustomerEstimate,saveHourlyScenario,readNormalDay,saveNormalDay} from '../server/utils/saba-hourly-capacity.mjs'
const scope={shop:'1',month:'1405/10',code:'4010001',unit:'ست',stage:'finished'}
const scenario={quantity:200,readyCut:true,efficiency:null,stages:[{stage:'elastic',seconds:25,resources:1},{stage:'sewing',seconds:30,resources:1},{stage:'packing',seconds:45,resources:1}]}
test('nominal parallel pipeline is distinct from sequential person minutes, and noncontinuous efficiency is never assumed',()=>{
 const x=parallelTiming(scenario)
 assert.equal(x.nominalPerHour,80);assert.equal(x.laborEquivalentPerHour,36);assert.equal(x.workMinutes,20000/60)
 assert.ok(x.idealHours>2.5&&x.idealHours<2.6);assert.equal(x.adjustedHours,null)
 const adjusted=parallelTiming({...scenario,efficiency:60})
 assert.equal(adjusted.adjustedPerHour,48);assert.ok(adjusted.adjustedHours>x.idealHours)
 assert.equal(parallelTiming({...scenario,readyCut:false}),null)
 assert.equal(parallelTiming({...scenario,stages:scenario.stages.map(s=>({...s,resources:0}))}),null)
 assert.equal(hypotheticalHours(200,1000,0),null);assert.deepEqual(hypotheticalHours(200,1000,480),{perHour:125,hours:1.6})
})
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.exec("CREATE TABLE saba_sepidar_daily_receipts(workshop TEXT,receipt_date TEXT,product_code TEXT,display_unit TEXT,final_equivalent INTEGER,center_code TEXT,receipt_quantity REAL);CREATE TABLE goods_master(code TEXT PRIMARY KEY,name TEXT,group_name TEXT,unit TEXT,active INTEGER,saleable INTEGER);INSERT INTO goods_master VALUES('4010001','ست گان بیمار','ست گان ها','عدد',1,1);")
 for(const [date,quantity,stage] of [['1405/09/01',100,1],['1405/09/02',240,1],['1405/09/05',999,1],['1405/09/02',999,0]])sql.prepare("INSERT INTO saba_sepidar_daily_receipts VALUES('1',?,'4010001','ست',?,'1011',?)").run(date,stage,quantity)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()}}
 return {sql,db}
}
test('weighted actual hourly rate uses matched same SKU, stage, receipt quantities and productive minutes, no shift default',async()=>{
 const {sql,db}=fixture()
 let e=await readHourlyEvidence(db,scope)
 assert.equal(e.summary.days,2);assert.equal(e.summary.quantity,340);assert.equal(e.summary.mean,170);assert.equal(e.matched.rate,null)
 const a={date:'1405/09/01',quantity:100,minutes:60,source:'گزارش فرضی آزمون',confirmed:true}
 assert.equal(await saveHourlyObservation(db,scope,{...a,confirmed:false}),false)
 assert.equal(await saveHourlyObservation(db,scope,{...a,quantity:101}),false)
 assert.equal(await saveHourlyObservation(db,scope,a),true)
 assert.equal((await readHourlyEvidence(db,scope)).matched.rate,null)
 assert.equal(await saveHourlyObservation(db,scope,{...a,date:'1405/09/02',quantity:240,minutes:120}),true)
 e=await readHourlyEvidence(db,scope)
 assert.equal(e.matched.rate,340/3);assert.equal(e.matched.matched,2);assert.equal(e.matched.minutes,180)
 assert.equal((await readHourlyCustomerEstimate(db,'1','1405/10','4010001','ست',200)).hours,Math.ceil(200/(340/3)*60)/60)
 sql.prepare("UPDATE saba_sepidar_daily_receipts SET receipt_quantity=241 WHERE receipt_date='1405/09/02' AND final_equivalent=1").run()
 assert.equal((await readHourlyEvidence(db,scope)).matched.mismatched,1)
 assert.equal(await readHourlyCustomerEstimate(db,'1','1405/10','4010001','ست',200),null)
 assert.equal(await saveHourlyScenario(db,scope,{...scenario,source:'برآورد آزمون',confirmed:false}),false)
 assert.equal(await saveHourlyScenario(db,scope,{...scenario,source:'برآورد آزمون',confirmed:true}),true)
 assert.equal(sql.prepare("SELECT count(*) n FROM saba_hourly_scenario_v1").get().n,1)
 assert.equal(sql.prepare("SELECT count(*) n FROM orders").get().n,0)
})
test('manager hourly page compiles, private API requires manager and origin checked on mutation',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const {descriptor,errors}=parse(read('../pages/saba-hourly-capacity.vue'));assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'hourly.vue',id:'hourly'}).errors,[])
 assert.match(read('../server/api/admin/saba-hourly-capacity.js'),/await requireSabaPlanningManager\(event,method==='POST'\)/)
 assert.match(read('../pages/saba-production-settings.vue'),/production\/hourly-capacity/)
 assert.match(read('../components/CustomerOrderReadiness.vue'),/hour|ساعت/)
})

test('usual productive day is manager-confirmed and scoped separately; no historical duration backfill',async()=>{
 const {sql,db}=fixture()
 assert.equal(await readNormalDay(db,'1'),null)
 assert.equal(await saveNormalDay(db,'1',{minutes:480,source:'گزارش فرضی آزمون',confirmed:false}),false)
 assert.equal(await saveNormalDay(db,'1',{minutes:480,source:'گزارش فرضی آزمون',confirmed:true}),true)
 assert.equal((await readNormalDay(db,'1')).minutes,480)
 assert.equal(await readNormalDay(db,'2'),null)
 assert.equal(sql.prepare("SELECT count(*) n FROM saba_hourly_observation_v1").get().n,0)
})

test('actual Saba-only manager helper accepts active customer planning_manager and denies ordinary/workshop/pending and cross-origin mutations',async()=>{
 const source=readFileSync(new URL('../server/utils/saba-internal-access.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const {internalProductionScope}=await import('../shared/saba-internal-access.mjs')
 const guard=Function('identity','readProductionStaffDelegation','internalProductionScope','setHeader','getRequestHeader','getRequestURL','createError',source+';return requireSabaPlanningManager')(
  async e=>({admin:false,user:{id:123,role:'customer'},status:e.member,db:{prepare(sql){return {bind(){return {first:async()=>sql.includes('roles')?{role:e.role}:{affiliation:e.affiliation}}}}}}}),
  async()=>null,internalProductionScope,()=>{},e=>e.origin,()=>({origin:'https://meditoos.ir'}),e=>Object.assign(Error(e.statusMessage),e))
 const manager={context:{},member:'active',role:'planning_manager',affiliation:'office',origin:'https://meditoos.ir'}
 assert.deepEqual(await guard(manager),{admin:false,manager:true,allowed:['1','2']})
 assert.equal((await guard({...manager,context:{}},true)).manager,true)
 for(const x of [{member:'pending'},{member:'revoked'},{role:'ordinary'},{role:'workshop_lead',affiliation:'workshop1'}])await assert.rejects(guard({...manager,...x,context:{}}),{statusCode:403})
 await assert.rejects(guard({...manager,context:{},origin:'https://else.invalid'},true),{statusCode:403})
 const page=readFileSync(new URL('../pages/saba-hourly-capacity.vue',import.meta.url),'utf8')
 assert.doesNotMatch(page,/\/api\/admin\/session|\/api\/admin\/saba-planner-goods/)
 assert.match(page,/catalog:'1'/)
})
