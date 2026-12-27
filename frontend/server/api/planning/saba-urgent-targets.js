import {readUrgentMonth} from '../../utils/saba-urgent-targets.js'
import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../../shared/saba-internal-access.mjs'
import {solar,tehranToday,monthDates} from '../../../shared/saba-survey.mjs'
import {urgentDayEditable,normalizeUrgentTargets,urgentDaySummary,specialMonthTotals,dailySpecialCatalog,partitionDailySpecialTargets} from '../../../shared/saba-urgent-target.mjs'
import {commercialPlanStatus} from '../../../shared/saba-commercial-capacity.mjs'
import {readManualProductionTargets} from '../../utils/saba-product-targets.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
const table='saba_daily_urgent_targets_v1'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
async function exists(db,name){return !!(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first())}
async function read(db,shop,date){const row=await exists(db,table)?await db.prepare('SELECT revision,rows_json FROM '+table+' WHERE shop=? AND date=?').bind(shop,date).first():null;return row?{revision:row.revision,rows:JSON.parse(row.rows_json)}:{revision:0,rows:[]}}
export default defineEventHandler(async event=>{
 const method=getMethod(event),scope=await requireInternalProduction(event),q=getQuery(event),shop=scopedWorkshop(scope,q.workshop),date=q.date
 if(!['GET','PUT'].includes(method))fail(405,'درخواست نامعتبر')
 if(!shop||typeof date!=='string'||solar(date)!==date)fail(400,'روز یا کارگاه نامعتبر')
 const canManage=scope.manager===true&&scope.staffReadOnly!==true
 if(method==='PUT'&&(!canManage||getRequestHeader(event,'origin')!==getRequestURL(event).origin))fail(403,'دسترسی مدیر تولید لازم است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست')
 const today=tehranToday(),month=date.slice(0,7),closure=await savedProductionPlan(db,month,shop),closed=closure?.plan?.closed??[]
 const stored=await read(db,shop,date),editable=canManage&&urgentDayEditable(date,today,closed)
 let goods=[],valid=stored.rows,held=[]
 if(canManage||stored.rows.length){const raw=await readPlannerGoods(db);if(!raw?.length)fail(503,'فهرست کالا در دسترس نیست');goods=plannerCatalog(raw,sabaGoods,registrationSeed);({valid,held}=partitionDailySpecialTargets(stored.rows,goods,shop))}
 if(method==='PUT'){
  if(!editable)fail(400,'فقط روز کاری جاری یا آینده با تقویم تأییدشده قابل ویرایش است')
  const body=await readBody(event)
  if(!body||JSON.stringify(body).length>100000||body.expectedRevision!==stored.revision)fail(409,'نسخه هدف تغییر کرده؛ دوباره بارگیری کنید')
  let rows;try{rows=normalizeUrgentTargets(body.rows,goods,shop,date,today,closed)}catch(e){fail(400,e.message)}
  await db.prepare('CREATE TABLE IF NOT EXISTS '+table+' (shop TEXT NOT NULL,date TEXT NOT NULL,revision INTEGER NOT NULL,rows_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(shop,date))').run()
  const closureTable=await exists(db,'saba_production_plan_settings'),closureRevision=closure?.revision??0
  if(!closureTable&&closureRevision!==0)fail(409,'تقویم تغییر کرده است')
  const guard=closureTable?'COALESCE((SELECT revision FROM saba_production_plan_settings WHERE month=? AND workshop=?),0)=?':'1=1'
  const args=closureTable?[month,shop,closureRevision]:[]
  const result=await db.prepare('INSERT INTO '+table+' (shop,date,revision,rows_json,updated_at) SELECT ?,?,?,?,? WHERE '+guard+' ON CONFLICT(shop,date) DO UPDATE SET revision=excluded.revision,rows_json=excluded.rows_json,updated_at=excluded.updated_at WHERE '+table+'.revision=?').bind(shop,date,stored.revision+1,JSON.stringify([...rows,...held]),new Date().toISOString(),...args,stored.revision).run()
  if(result.meta?.changes!==1)fail(409,'نسخه هدف تغییر کرده؛ دوباره بارگیری کنید')
  return {saved:true,date,shop,revision:stored.revision+1,targets:[...rows,...held.map(r=>({...r,held:true}))]}
 }
 let orders=[],known=false,assignments=[],current=false
 if(await exists(db,'saba_commercial_demand_v1')){
  const result=await db.prepare('SELECT request_id,line_number,product_code,product_name,unit,quantity,due_date,urgent FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=? ORDER BY due_date LIMIT 1001').bind(shop,monthDates(month+'/01').at(-1)).all()
  if(result.results?.length<=1000){known=true;orders=result.results.map(r=>({id:r.request_id+':'+r.line_number,shop,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date,urgent:r.urgent===1,confirmed:true}))}
 }
 if(known&&await exists(db,'saba_commercial_plan_state_v1')){
  const row=await db.prepare('SELECT revision,context,assignments FROM saba_commercial_plan_state_v1 WHERE shop=? AND month=?').bind(shop,month).first()
  if(row){const saved={revision:row.revision,context:JSON.parse(row.context)};current=commercialPlanStatus(saved,orders,today)==='current'&&(saved.context?.urgentVersion??'[]')===JSON.stringify(await readUrgentMonth(db,shop,month));if(current)assignments=JSON.parse(row.assignments)}
 }
 const base=(await readManualProductionTargets(db,shop,month)).rows
 const monthRows=await readUrgentMonth(db,shop,month)
 const eligibleRows=goods.length?partitionDailySpecialTargets(monthRows,goods,shop).valid:monthRows
 const monthSpecial=specialMonthTotals(eligibleRows).map(r=>{const baseline=base.find(b=>b.code===r.code&&b.unit===r.unit)?.quantity??null;return {...r,baseline,basePlusNet:baseline===null?null:baseline+r.net}})
 return {shop,date,revision:stored.revision,canManage,editable,known,current,rows:urgentDaySummary(valid,orders,assignments,date,current),targets:valid,monthSpecial,...(canManage?{catalog:dailySpecialCatalog(goods,shop),heldCount:held.length}:{})}
})
