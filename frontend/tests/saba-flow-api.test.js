import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {mayReviewSaba} from '../shared/saba-production-review.mjs'
import {validateFlowSnapshot,assertRetainedDrafts,movementKey,blankFlow} from '../shared/saba-flow-review.mjs'
const raw=fs.readFileSync(new URL('../server/api/admin/saba-flow-review.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export default defineEventHandler(async event=>','return (async event=>')
const today='1405/10/02'
function env(){
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec("CREATE TABLE planning_daily_roles(user_id INTEGER,role TEXT); INSERT INTO planning_daily_roles VALUES(1,'planning_manager'),(2,'ordinary'); CREATE TABLE planning_team_members(user_id INTEGER,state TEXT); INSERT INTO planning_team_members VALUES(1,'active'),(2,'active'); CREATE TABLE goods_master(code TEXT,name TEXT,active INTEGER); INSERT INTO goods_master VALUES('1010001','اسپان',1),('2040002','برش گان',1); CREATE TABLE operational_stock(code TEXT,balance REAL); INSERT INTO operational_stock VALUES('1010001',1234);")
 const db={prepare:sql=>{const s=sqlite.prepare(sql);return {bind:(...values)=>({first:async()=>s.get(...values),run:async()=>({meta:s.run(...values)}),all:async()=>({results:s.all(...values)})}),first:async()=>s.get(),run:async()=>({meta:s.run()}),all:async()=>({results:s.all()})}}}
 const handler=new Function('identity','mayReviewSaba','validateFlowSnapshot','assertRetainedDrafts','movementKey','tehranToday','createError','setHeader','getMethod','getRequestHeader','readBody',raw)(async e=>({...e.actor,db}),mayReviewSaba,validateFlowSnapshot,assertRetainedDrafts,movementKey,()=>today,e=>Object.assign(Error(e.message),e),()=>{},e=>e.method,()=>null,async e=>e.body)
 const call=(method,body,actor={status:'active',user:{id:1}})=>handler({method,body,actor})
 return {sqlite,call}
}
const issue={source:'google-v24',date:today,workshop:'1',reportId:'r1',rowId:'x1',kind:'rawIssue',from:'11',to:null,sku:'1010001',quantity:2,unit:'متر',status:'pending_review'}
test('manager-only snapshot API; changes isolated, optimistic revision, no posting',async()=>{
 const {sqlite,call}=env()
 await assert.rejects(()=>call('GET',null,{status:'active',user:{id:2}}),e=>e.statusCode===403)
 assert.equal(sqlite.prepare("SELECT name FROM sqlite_master WHERE name='saba_flow_review'").get(),undefined)
 await assert.rejects(()=>call('GET',null,{status:'pending',user:{id:1}}),e=>e.statusCode===403)
 const start=await call('GET');assert.equal(start.revision,0)
 const snap={...blankFlow(today),movements:[issue]}
 const saved=await call('POST',{snapshot:snap,revision:0});assert.equal(saved.revision,1)
 await assert.rejects(()=>call('POST',{snapshot:snap,revision:0}),e=>e.statusCode===409)
 await assert.rejects(()=>call('POST',{snapshot:blankFlow(today),revision:1}),e=>e.statusCode===400)
 await assert.rejects(()=>call('POST',{snapshot:{...snap,movements:[issue,{...issue,sku:'9999999',rowId:'x2'}]},revision:1}),e=>e.statusCode===400)
 const next=await call('GET');assert.equal(next.snapshot.movements[0].status,'pending_review')
 assert.equal(sqlite.prepare('SELECT balance FROM operational_stock').get().balance,1234)
 sqlite.close()
})
