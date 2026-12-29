import test from 'node:test'
import assert from 'node:assert/strict'
import {paperRegistration,paperDailyProduction} from '../shared/saba-paper-registration.mjs'
const date='1405/10/06',shop='2',asof='1405/10/08',row={code:'4100008',nameRaw:'لباس عرفان',quantity:60,unit:'عدد'}
const p={date,shop,stage:'pack',rows:[row],siteDailyProduction:{version:1,approval:'owner-requested',productionDate:date,workshop:shop,sourceAsOf:asof,rows:[{row:0,code:row.code,quantity:60,confirmed:true,sourceStatus:'missing'}]}}
const record=x=>({id:'p1',date,shop,stage:'pack',status:'pending',rows:JSON.stringify(x.rows),effective_payload:JSON.stringify(x)})
test('paper day remains actual even when not found in current Sepidar snapshot',()=>{
 const s=paperRegistration(p,{active_as_of:asof});assert.equal(s.sepidarStatus,'missing');assert.equal(s.dailyConfirmed,true)
 const result=paperDailyProduction([record(p)],date,shop,x=>x,asof)
 assert.equal(result.actual.length,1);assert.equal(result.actual[0].quantity,60);assert.equal(result.actual[0].sepidarStatus,'missing');assert.equal(result.pendingRecords.length,0)
})
test('registration evidence and stale imports cannot falsely mark a report missing',()=>{
 assert.equal(paperRegistration(p,{registered_match:1,active_as_of:asof}).sepidarStatus,'registered')
 assert.equal(paperRegistration(p,{active_as_of:'1405/10/09'}).sepidarStatus,'review')
 assert.equal(paperRegistration({...p,siteDailyProduction:undefined},{active_as_of:asof}).dailyConfirmed,false)
})
test('separate confirmed paper reports sum, but do not double count existing accounting output',()=>{
 const a=record(p), b={...record(p),id:'p2'}
 const result=paperDailyProduction([a,b],date,shop,x=>x,asof)
 assert.equal(result.actual[0].quantity,120)
 const existing=[{shop,code:row.code,stage:'finished',unit:'عدد',quantity:120}]
 assert.equal(paperDailyProduction([a,b],date,shop,x=>x,asof,existing).actual.length,0)
 assert.equal(paperDailyProduction([a,b],date,shop,x=>x,asof,[{...existing[0],quantity:100}]).partial,true)
})
test('month-only, unreviewed and mismatched code do not count as actual',()=>{
 const bad={...p,siteDailyProduction:{...p.siteDailyProduction,rows:[{...p.siteDailyProduction.rows[0],code:'OTHER'}]}}
 assert.equal(paperDailyProduction([record(bad)],date,shop,x=>x,asof).actual.length,0)
 assert.equal(paperDailyProduction([record({...p,date:null})],date,shop,x=>x,asof).actual.length,0)
})
