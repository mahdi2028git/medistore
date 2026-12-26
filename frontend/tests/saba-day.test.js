import test from 'node:test'
import assert from 'node:assert/strict'
import {openDay,addProduct,finalizeDay,withDays,migrateDays} from '../shared/saba-day.mjs'
import {saveLocal,openLocal} from '../shared/saba-local.mjs'
const job=(shop,code)=>({shop,code,name:code,unit:'عدد',actual:[],logs:[],steps:[],parts:[],days:[]})
test('two independent workshop forms on one Persian date, encrypted round trip, no repeated product or day',async()=>{
 const form={version:1,resources:[],jobs:[job('1','A'),job('2','A'),job('2','B')]}
 const a=openDay(form,'1','۱۴۰۵/۱/۲'),b=openDay(form,'2','1405-01-02')
 assert.equal(openDay(form,'1','1405/01/02'),a)
 assert.equal(openDay(form,'2','۱۴۰۵/۰۱/۰۲'),b)
 assert.equal(openDay(form,'3','1405/01/02'),null)
 assert.equal(Object.keys(form.daily).length,2)
 for(const j of form.jobs){addProduct(a,j);addProduct(b,j);addProduct(b,j)}
 assert.equal(a.rows.length,1)
 assert.equal(b.rows.length,2)
 a.rows[0].good=0;b.rows[0].good=37;b.rows[1].good=20
 a.logs.push({key:a.rows[0].key,stage:'دوخت',shift:'صبح',cause:'برق',stop:15,kind:'ناگهانی',impact:'جزئی',off:'10:00',on:'11:00'})
 assert.equal(finalizeDay(a),'')
 assert.equal(b.final,false)
 assert.equal(b.logs.length,0)
 const password='test fixture 456'
 const read=await openLocal(await saveLocal(form,password),password)
 assert.deepEqual(withDays(read).jobs.map(j=>j.actual.map(r=>r.good)),[[0],[],[]])
 assert.equal(finalizeDay(openDay(read,'2','۱۴۰۵/۰۱/۰۲')),'')
 assert.deepEqual(withDays(read).jobs.map(j=>j.actual.map(r=>r.good)),[[0],[37],[20]])
 assert.equal(openDay(read,'1','1405/01/03').rows.length,0)
})
test('older local days migrate once; no fabricated zero for missing output',()=>{
 const j=job('1','A')
 j.actual=[{date:'1403/12/30',good:3}]
 const data=migrateDays({jobs:[j]})
 assert.equal(withDays(migrateDays(data)).jobs[0].actual.length,1)
 const incomplete=openDay(data,'1','1404/01/01')
 addProduct(incomplete,j)
 assert.ok(finalizeDay(incomplete))
 assert.equal(incomplete.final,false)
})

import {readFileSync} from 'node:fs'
test('private survey middleware refuses anonymous traffic and leaves unrelated paths alone',async()=>{
 const src=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 const run=new Function('defineEventHandler','getRequestURL','currentImedAdmin','setHeader','sendRedirect',
  src.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,e=>e,e=>e.admin,(e,k,v)=>e.cache=v,(e,path,status)=>[path,status])
 const event={pathname:'/dashboard/saba-capacity-survey/',context:{}}
 assert.deepEqual(await run(event),['/dashboard',302])
 assert.equal(event.cache,'private, no-store')
 assert.equal(await run({...event,admin:true}),undefined)
 assert.equal(await run({pathname:'/'}),undefined)
})


test('optional power loss defaults to zero on explicit completed report only',()=>{
 const j=job('1','A'),data={jobs:[j]},r=openDay(data,'1','1405/10/05')
 addProduct(r,j);r.rows[0].good=10
 const l={key:r.rows[0].key,stage:'دوخت',shift:'صبح',cause:'بدون توقف',stop:0}
 r.logs.push(l)
 assert.equal(finalizeDay(r),'');assert.equal(l.powerLost,0)
 const incomplete=openDay(data,'1','1405/10/06');addProduct(incomplete,j)
 const l2={...l,powerLost:undefined,key:incomplete.rows[0].key}
 incomplete.logs.push(l2);assert.ok(finalizeDay(incomplete));assert.equal(l2.powerLost,undefined)
 incomplete.rows[0].good=10;l2.powerLost=-1;assert.ok(finalizeDay(incomplete))
 l2.powerLost='nonsense';assert.ok(finalizeDay(incomplete))
 l2.powerLost=12;assert.equal(finalizeDay(incomplete),'');assert.equal(l2.powerLost,12)
 const old={...r,final:false,logs:[{...l,powerLost:undefined}]}
 assert.equal(finalizeDay(old,{legacy:true}),'');assert.equal(old.logs[0].powerLost,undefined)
})
