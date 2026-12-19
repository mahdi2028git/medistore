import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareImport} from '../shared/saba-import.mjs'
import {report,delivery} from '../shared/saba-report.mjs'
import {withDays} from '../shared/saba-day.mjs'
const goods=[1,2,1,0].map((shop,i)=>({shop,name:'مدل'+i,code:'00'+i,basis:'عدد'}))
const form={jobs:[],daily:{},resources:[],start:'1405/01/01'}
const sheet=(...rows)=>rows.map((values,i)=>({index:i+2,values}))
const book={کالا:sheet(['۱','۰۰۰','','مدل0','عدد',''],['2','001','','مدل1','عدد','']),روز:sheet(
 ['1','000','','۱۴۰۵/۱/۱','۰','','','بله'],['2','001','','1405/01/01','420','0','','بله'],
 ['1','000','','1405/1/2','500','','','بله']),شیفت:[],توقف:[]}
test('preview only, independent final dates, zero and missing, verified catalog',()=>{
 const v=prepareImport(book,form,goods)
 assert.deepEqual(v.errors,[])
 assert.equal(form.jobs.length,0)
 assert.equal(report(withDays(v.next),goods)[0].mean,null)
 for(const d of v.days)d.final=true
 const rows=report(withDays(v.next),goods)
 assert.equal(rows.length,3)
 assert.deepEqual(rows[0].range,[0,500])
 assert.equal(rows[0].actual[0].waste,null)
 assert.equal(rows[1].mean,420)
 assert.equal(rows[1].range,null)
 assert.equal(rows[2].mean,null)
 assert.equal(prepareImport(book,v.next,goods).next,null)
 const invalid=structuredClone(book)
 invalid.روز[0].values[4]=''
 assert.equal(prepareImport(invalid,form,goods).next,null)
})
test('delivery skips unallocated date, missing rate and partial costs',()=>{
 const row={p:{withPower:{daily:450}},j:{days:['1405/01/01','1405/01/03','1405/01/04']}}
 const run=r=>delivery(r,form.start,'1405/01/04','۱۰۰۰',['1','2','3','4',''],form.start)
 assert.deepEqual(run(row),{needed:3,finish:'1405/01/04',limit:1350,possible:true,available:1000,shortfall:0,total:null,unit:null})
 const late=delivery(row,form.start,'۱۴۰۵/۰۱/۰۳','۱۰۰۰',['1','2','3','4','0'],form.start)
 assert.equal(late.shortfall,100)
 assert.equal(late.available,900)
 assert.equal(late.finish,'1405/01/04')
 assert.equal(late.total,10000)
 assert.equal(run({}).limit,undefined)
})
import {production,lost,nonElectric} from '../shared/saba-pack.mjs'
test('complete sets, real packages and power loss remain distinct',()=>{
 const r={unit:'ست',components:['گان','شلوار','کلاه'].map((name,i)=>({name,perSet:1,good:[1000,600,400][i]})),good:400,packSize:100}
 assert.deepEqual(production(r),{ceiling:400,limit:4,issue:'',available:null})
 assert.equal(production({...r,packed:4}).available,400)
 assert.equal(production({...r,good:99,packed:0}).limit,0)
 assert.ok(production({...r,good:99,packed:1}).issue)
 assert.equal(production({...r,good:undefined}).limit,null)
 r.components[0].perSet=3
 assert.equal(production(r).ceiling,333)
 r.components[0].good=r.components[2].good=r.good=0
 assert.equal(production(r).ceiling,0)
 assert.equal(lost({}),null)
 assert.equal(lost({powerLost:0}),0)
 const legacy={cause:'برق',stop:30}
 assert.equal(lost(legacy),30)
 assert.equal(nonElectric(legacy),null)
})

import {sewingIssue} from '../shared/saba-pack.mjs'
test('combined sewing is one operation in workshop two only',()=>{
 assert.equal(sewingIssue('2',['برش','دوخت و دکمه‌زنی','اتو']),'')
 assert.equal(sewingIssue('2',['برش','دوخت','اتو']),'')
 assert.ok(sewingIssue('2',['دوخت','دوخت و دکمه‌زنی']))
 assert.ok(sewingIssue('2',['دوخت و دکمه‌زنی','دکمه‌زنی']))
 assert.ok(sewingIssue('1',['دوخت و دکمه‌زنی']))
})

import {patientWear} from '../shared/saba-pack.mjs'
test('combined operation limited to workshop two patient wear',()=>{
 const j={shop:'2',code:'4129999',name:'لباس بیمار زنانه نمونه'}
 assert.ok(patientWear(j))
 for(const name of ['اسکراب','کیف بیمار','رول ملحفه','ساک عرفان','گان بیمار'])assert.equal(patientWear({...j,name}),false)
 assert.equal(patientWear({...j,shop:'1'}),false)
 assert.equal(patientWear({...j,code:'4209999'}),false)
})

import {estimate} from '../public/saba-make-estimate.mjs'
test('planner deadline includes the last working day, accounts for extra losses once and respects missing dates',()=>{
 const x={qty:1000,basis:'عدد',mode:'plan',start:'1405/01/01',due:'۱۴۰۵/۰۱/۰۳',off:[],holidays:['1405/01/02'],calendarOK:true,routeOK:true,steps:[{name:'دوخت',rate:450}],samples:[],shift:450,stop:0,power:0,setup:0,busy:0}
 assert.deepEqual(estimate(x).deadline,{available:900,shortfall:100})
 assert.equal(estimate(x).time.finish,'1405/01/04')
 assert.equal(estimate({...x,setup:30,power:30,busy:10}).deadline.available,800)
 assert.equal(estimate({...x,due:''}).deadline,undefined)
 assert.equal(estimate({...x,due:x.start,holidays:[x.start]}).deadline.available,0)
 assert.equal(estimate({...x,steps:[{name:'دوخت',rate:null}]}).deadline,undefined)
})
