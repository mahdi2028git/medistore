import {readManualProductionTargets} from './saba-product-targets.js'
import {savedProductionPlan} from './saba-production-settings.js'
import {receiptActuals,validateTargetAssignments,targetCalendarDays,targetKey} from '../../shared/saba-target-calendar.mjs'
import {partitionManualTargets} from '../../shared/saba-product-targets.mjs'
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
 let receipts=[],truncated=false,catalogIssue=false,heldKeys=new Set()
 const codes=[...new Set(manual.rows.map(r=>r.code))]
 if(codes.length)try{
  const master=[]
  for(let i=0;i<codes.length;i+=65){const chunk=codes.slice(i,i+65),{results}=await db.prepare('SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code IN ('+chunk.map(()=>'?').join(',')+')').bind(...chunk).all();master.push(...results)}
  heldKeys=new Set(partitionManualTargets(manual.rows,plannerCatalog(master,sabaGoods,registrationSeed),shop).held.map(targetKey))
 }catch{catalogIssue=true;heldKeys=new Set(manual.rows.map(targetKey))}
 if(manual.rows.length&&month<=today.slice(0,7)){
  try{
   if(!await exists(db,'saba_sepidar_daily_receipts'))truncated=true
   else{
    for(let i=0;i<codes.length;i+=65){
     const chunk=codes.slice(i,i+65)
     const {results}=await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND receipt_date<=? AND final_equivalent=1 AND product_code IN ("+chunk.map(()=>'?').join(',')+") ORDER BY receipt_date,event_id LIMIT 1501").bind(shop,month+'/01',month+'/31',today,...chunk).all()
     receipts.push(...results);if(receipts.length>1500){truncated=true;break}
    }
   }
  }catch{truncated=true}
 }
 const progress=receiptActuals(receipts,manual.rows,shop,month,today,truncated,heldKeys)
 const targetRevision=manual.revision,closureRevision=closure?.revision??0
 return {month,shop,today,closed,canManage,targets:progress.targets,receiptIssue:progress.receiptIssue,catalogIssue,actualPartial:true,...stored,targetRevision,closureRevision,stale:stored.revision>0&&(stored.savedTargetRevision!==targetRevision||stored.savedClosureRevision!==closureRevision)}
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
