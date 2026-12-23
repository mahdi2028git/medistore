import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {stationAccess} from '../shared/saba-cutting.mjs'
import fs from 'node:fs'
const raw=fs.readFileSync(new URL('../server/api/planning/saba-workshop-summary.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export default defineEventHandler(async event=>','return (async event=>')
const today='1405/10/02'
test('workshop scope, authenticated history, totals independent of history date; pending excludes linked approvals',async()=>{
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec("CREATE TABLE planning_daily_roles(user_id INTEGER,role TEXT); INSERT INTO planning_daily_roles VALUES(1,'worker'),(2,'worker'); CREATE TABLE planning_daily_profiles(user_id INTEGER,affiliation TEXT); INSERT INTO planning_daily_profiles VALUES(1,'workshop1'),(2,'workshop2'); CREATE TABLE saba_cutting_daily(id TEXT NOT NULL,user_id INTEGER NOT NULL,day TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,id));")
 const db={prepare:sql=>{const s=sqlite.prepare(sql);return {bind:(...v)=>({first:async()=>s.get(...v),run:async()=>({meta:s.run(...v)}),all:async()=>({results:s.all(...v)})}),run:async()=>({meta:s.run()})}}}
 const insert=(id,workshop,day,recordType,quantity,reportReference,station='13')=>sqlite.prepare('INSERT INTO saba_cutting_daily VALUES(?,?,?,?,?)').run(id,Number(workshop),day,JSON.stringify({workshop,station,productCode:'2000009',productName:'Synthetic',unit:'عدد',recordType,reportReference,approvedCount:recordType==='packing-approval'?quantity:null,packedQuantity:recordType==='packing-report'?quantity:null,deliveredCount:recordType==='handoff'?quantity:null}),day)
 insert('a','1','1405/10/01','packing-approval',10,'a')
 insert('b','1',today,'packing-report',6,'b')
 insert('c','1',today,'packing-approval',6,'b')
 insert('d','1',today,'packing-report',2,'d')
 insert('e','1',today,'handoff',999,'e','11')
 insert('f','2',today,'packing-approval',100,'f')
 const handler=new Function('identity','stationAccess','tehranToday','solar','createError','setHeader','getMethod','getQuery',raw)(async e=>({status:'active',user:{id:e.user},db}),stationAccess,()=>today,d=>d,e=>Object.assign(Error(e.message),e),()=>{},()=> 'GET',e=>e.query)
 await assert.rejects(()=>handler({user:1,query:{workshop:'2'}}),e=>e.statusCode===403)
 const result=await handler({user:1,query:{workshop:'1',date:'1405/10/01'}})
 const t=result.totals[0];assert.equal(t.approvedTotal,16);assert.equal(t.approvedToday,6);assert.equal(t.pendingTotal,2);assert.equal(t.pendingToday,2);assert.equal(result.history.length,1);assert.equal(result.history[0].approvedCount,10)
 assert.equal(result.history[0].user_id,undefined)
 const second=await handler({user:2,query:{workshop:'2'}});assert.equal(second.totals[0].approvedToday,100)
 sqlite.close()
})
