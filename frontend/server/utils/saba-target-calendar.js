import {readUrgentMonthState} from './saba-urgent-targets.js'
import {dailySpecialCatalog,partitionDailySpecialTargets} from '../../shared/saba-urgent-target.mjs'
import {readManualProductionTargets} from './saba-product-targets.js'
import {savedProductionPlan} from './saba-production-settings.js'
import {receiptActuals,validateTargetAssignments,targetCalendarDays,targetKey} from '../../shared/saba-target-calendar.mjs'
import {solar} from '../../shared/saba-survey.mjs'
import {previousCapacityMonths} from '../../shared/saba-observed-daily-capacity.mjs'
import {drapeGroupEvidence} from '../../shared/saba-drape-priority.mjs'
import {reconciledRollingEvents,outsideRecurringForecasts} from '../../shared/saba-rolling-targets.mjs'
import {receivedWorkshopReports} from './saba-received-reports.js'
import {unifiedProductionReports} from './saba-unified-production-reports.js'
import {observedDailyCapacity} from './saba-observed-daily-capacity.js'
import {readPlannerGoods} from './saba-planner-goods.js'
import {partitionManualTargets,manualTargetCatalog} from '../../shared/saba-product-targets.mjs'
import {plannerCatalog} from '../saba/planner-catalog.mjs'
import {sabaGoods} from './saba-goods.js'
import {registrationSeed} from './registration-seed.js'
const table='saba_target_calendar_assignments_v1'
const schema="CREATE TABLE IF NOT EXISTS "+table+" (month TEXT NOT NULL,workshop TEXT NOT NULL,revision INTEGER NOT NULL,target_revision INTEGER NOT NULL,closure_revision INTEGER NOT NULL,rows_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(month,workshop))"
const exists=async(db,name)=>!!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first()
export async function readTargetCalendarAssignments(db,shop,month,knownTable=false){
 if(!knownTable&&!await exists(db,table))return {revision:0,rows:[],savedTargetRevision:null,savedClosureRevision:null,updatedAt:null}
 const r=await db.prepare("SELECT revision,target_revision,closure_revision,rows_json,updated_at FROM "+table+" WHERE month=? AND workshop=?").bind(month,shop).first()
 if(!r)return {revision:0,rows:[],savedTargetRevision:null,savedClosureRevision:null,updatedAt:null}
 const rows=JSON.parse(r.rows_json)
 if(!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isSafeInteger(r.target_revision)||!Number.isSafeInteger(r.closure_revision)||!Array.isArray(rows)||rows.length>2000||rows.some(x=>typeof x.code!=='string'||!['عدد','ست'].includes(x.unit)||!Number.isSafeInteger(x.quantity)||x.quantity<=0||x.quantity>1000000||typeof x.date!=='string'||!x.date.startsWith(month+'/')))throw Error('Invalid stored calendar assignments')
 return {revision:r.revision,rows,savedTargetRevision:r.target_revision,savedClosureRevision:r.closure_revision,updatedAt:r.updated_at}
}
export async function readTargetCalendar(db,shop,month,today,canManage){
 const [manual,closure,stored]=await Promise.all([readManualProductionTargets(db,shop,month),savedProductionPlan(db,month,shop),readTargetCalendarAssignments(db,shop,month)])
 const closed=targetCalendarDays(month,closure?.plan?.closed??[],today).closed
 let receipts=[],truncated=false,catalogIssue=false,heldKeys=new Set(),fullCatalog=null,specialCatalog=[],specialRows=[],specialRevisions={},specialIssue=false
 try{const entry=await readUrgentMonthState(db,shop,month,2000);specialRows=entry.rows;specialRevisions=entry.revisions}catch{specialIssue=true}
 if(canManage)try{const master=await readPlannerGoods(db);if(!master?.length)throw Error('catalog');fullCatalog=plannerCatalog(master,sabaGoods,registrationSeed);specialCatalog=dailySpecialCatalog(fullCatalog,shop);const partition=partitionDailySpecialTargets(specialRows,fullCatalog,shop);specialRows=[...partition.valid,...partition.held.map(r=>({...r,held:true}))]}catch{specialIssue=true}
 const codes=[...new Set(manual.rows.map(r=>r.code))]
 if(codes.length)try{
  if(fullCatalog){heldKeys=new Set(partitionManualTargets(manual.rows,fullCatalog,shop).held.map(targetKey))}else{
  const master=[]
  for(let i=0;i<codes.length;i+=65){const chunk=codes.slice(i,i+65),{results}=await db.prepare('SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code IN ('+chunk.map(()=>'?').join(',')+')').bind(...chunk).all();master.push(...results)}
  heldKeys=new Set(partitionManualTargets(manual.rows,plannerCatalog(master,sabaGoods,registrationSeed),shop).held.map(targetKey))}
 }catch{catalogIssue=true;heldKeys=new Set(manual.rows.map(targetKey))}
 if(manual.rows.length&&month<=today.slice(0,7)){
  try{
   if(!await exists(db,'saba_sepidar_daily_receipts'))truncated=true
   else{
    for(let i=0;i<codes.length;i+=65){
     const chunk=codes.slice(i,i+65)
     const {results}=await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND receipt_date<=? AND final_equivalent=1 AND product_code IN ("+chunk.map(()=>'?').join(',')+") ORDER BY receipt_date,event_id LIMIT 1501").bind(shop,month+'/01',month+'/31',today,...chunk).all()
     receipts.push(...results);if(receipts.length>1500){truncated=true;break}
    }
   }
  }catch{truncated=true}
 }
 const progress=receiptActuals(receipts,manual.rows,shop,month,today,truncated,heldKeys)
 let acceptedIssue=false,drapeEvidence=null,proposedTargets=[],actualEvents=progress.actualEvents
 // Reuse the same approved/receipt source-separated projection as the scoped
 // target view. Keep the known receipt-only result on incomplete reads.
 if(manual.rows.length&&month<=today.slice(0,7)&&!truncated&&!progress.receiptIssue)try{
  const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(r=>r.name))
  const received=await receivedWorkshopReports(db,names,month,shop,today)
  const unified=unifiedProductionReports({receipts},received,month,shop)
  if(unified.invalid||unified.truncated)acceptedIssue=true
  else{const accepted=reconciledRollingEvents(unified.rows.filter(r=>!heldKeys.has(targetKey(r))&&progress.targets.some(t=>targetKey(t)===targetKey(r))),shop,month,today);acceptedIssue=accepted.partial;actualEvents=[...progress.actualEvents.filter(r=>heldKeys.has(targetKey(r))),...accepted.events];for(const t of progress.targets){if(t.planningOnly)continue;const xs=accepted.events.filter(r=>targetKey(r)===targetKey(t));t.actual=xs.length?xs.reduce((n,r)=>n+r.quantity,0):null}}
 }catch{acceptedIssue=true}
 if(shop==='1'&&manual.revision>0&&month===today.slice(0,7))try{
  const prior=previousCapacityMonths(month),{results}=await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<? AND final_equivalent=1 AND product_code LIKE '304%' ORDER BY receipt_date,event_id LIMIT 1501").bind(shop,prior[0]+'/01',month+'/01').all()
  if(results.length<=1500){const observed=observedDailyCapacity(results,prior,shop);if(!observed.invalid)drapeEvidence=drapeGroupEvidence(observed.ranges,month,today)}
 }catch{}
 if(manual.revision===0)try{
  const catalog=manualTargetCatalog(fullCatalog??plannerCatalog(await readPlannerGoods(db),sabaGoods,registrationSeed),shop),{results}=await db.prepare('SELECT month,workshop,product_code,unit,ordered_quantity,source_as_of FROM saba_production_order_history WHERE workshop=? AND month<? ORDER BY month DESC LIMIT 1000').bind(shop,month).all()
  proposedTargets=outsideRecurringForecasts(catalog,[],shop,month,today,results).map(r=>({...r,month,actual:null,planningOnly:false,provisional:true}))
 }catch{}
 const targetRevision=manual.revision,closureRevision=closure?.revision??0
 return {month,shop,today,closed,canManage,specialRows,specialRevisions,specialIssue,...(canManage?{specialCatalog}:{}),targets:progress.targets,actualEvents,proposedTargets,drapeEvidence,receiptIssue:progress.receiptIssue||acceptedIssue,catalogIssue,actualPartial:true,...stored,targetRevision,closureRevision,stale:stored.revision>0&&(stored.savedTargetRevision!==targetRevision||stored.savedClosureRevision!==closureRevision)}
}
export async function saveTargetCalendar(db,shop,month,today,body,current){
 if(!body||!Number.isSafeInteger(body.revision)||body.revision<0||body.revision!==current.revision||body.targetRevision!==current.targetRevision||body.closureRevision!==current.closureRevision)return {conflict:true}
 let rows;try{rows=validateTargetAssignments(body.rows,current.rows,current.targets,month,current.closed,today)}catch(e){return {error:e.message}}
 await db.prepare(schema).run()
 // Guard the target and company closure revisions in the same SQL statement
 // as assignment CAS. Concurrent edits can't schedule against stale goals.
 const targetTable=await exists(db,'saba_manual_production_targets_v1')
 const closureTable=await exists(db,'saba_production_plan_settings')
 const guards=[],bindings=[]
 if(targetTable){guards.push("COALESCE((SELECT revision FROM saba_manual_production_targets_v1 WHERE month=? AND workshop=?),0)=?");bindings.push(month,shop,current.targetRevision)}
 else if(current.targetRevision!==0)return {conflict:true}
 if(closureTable){guards.push("COALESCE((SELECT revision FROM saba_production_plan_settings WHERE month=? AND workshop=?),0)=?");bindings.push(month,shop,current.closureRevision)}
 else if(current.closureRevision!==0)return {conflict:true}
 const now=new Date().toISOString(),next=current.revision+1
 const statement="INSERT INTO "+table+"(month,workshop,revision,target_revision,closure_revision,rows_json,updated_at) SELECT ?,?,?,?,?,?,? WHERE "+(guards.join(' AND ')||'1=1')+" ON CONFLICT(month,workshop) DO UPDATE SET revision=excluded.revision,target_revision=excluded.target_revision,closure_revision=excluded.closure_revision,rows_json=excluded.rows_json,updated_at=excluded.updated_at WHERE "+table+".revision=?"
 const result=await db.prepare(statement).bind(month,shop,next,current.targetRevision,current.closureRevision,JSON.stringify(rows),now,...bindings,current.revision).run()
 if(result.meta?.changes!==1)return {conflict:true}
 return {state:{...current,revision:next,rows,savedTargetRevision:current.targetRevision,savedClosureRevision:current.closureRevision,updatedAt:now,stale:false}}
}
