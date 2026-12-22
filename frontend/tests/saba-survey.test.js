import {test} from 'node:test'
import assert from 'node:assert/strict'
import {surveyPlan,weekDates,monthDates,solar,tehranToday,duration,isSabaHoliday} from '../shared/saba-survey.mjs'
import {saveLocal,openLocal} from '../shared/saba-local.mjs'
const start='1405/01/01'
const step={name:'دوخت',people:'P',machines:'M',time:120,other:0,base:120,rate:500,power:0}
const job=(shop,name)=>({shop,name,code:name,unit:'عدد',estimate:600,steps:[{...step}],actual:[],logs:[],days:weekDates(start),calendarOK:true,routeOK:true,material:'کافی',parts:[]})
function setup(){
 const resources=['P','M'].map((id,i)=>({id,type:i?'ماشین':'نفر',skill:'دوخت',status:'فعال',start:'08:00',end:'16:00',rest:60,absence:60}))
 return {version:1,start,resources,jobs:[job('1','گان بیمار تک'),job('2','رول ملحفه'),job('2','اسکراب')]}
}
test('Tehran midnight and Persian leap/normal year and month rollover',()=>{
 assert.equal(tehranToday(new Date('2025-03-20T20:29:59Z')),'1403/12/30')
 assert.equal(tehranToday(new Date('2025-03-20T20:30:00Z')),'1404/01/01')
 assert.equal(weekDates('۱۴۰۳/۱۲/۲۹')[2],'1404/01/01')
 assert.equal(weekDates('۱۴۰۴/۱۲/۲۹')[1],start)
 assert.equal(solar('۱۴۰۴/۱۲/۳۰'),null)
 assert.equal(monthDates('1405-06-30').length,31)
 assert.equal(weekDates('1405-06-31')[1],'1405/07/01')
})
test('three models share the same worker and machine; no double counting',()=>{
 const d=setup()
 assert.deepEqual(surveyPlan(d).rows.map(r=>r.normal.daily),[500,500,500])
 for(const r of d.resources){
  r.absence++
  assert.match(surveyPlan(d).reason,/تداخل/)
  r.absence--
 }
 d.resources[1].status='رزرو'
 assert.match(surveyPlan(d).reason,/تداخل/)
})
test('sets, material limit and equal zero vs missing',()=>{
 const d=setup(),j=d.jobs[2]
 j.unit='ست'
 j.parts=[1000,600,400].map((good,n)=>({name:['گان','شلوار','کلاه'][n],good,perSet:1}))
 assert.equal(surveyPlan(d).rows[2].normal.daily,400)
 j.material='محدود'
 assert.ok(surveyPlan(d).reason)
 j.cap=0
 assert.equal(surveyPlan(d).rows[2].normal.daily,0)
})
test('power scenario uses effective minutes once and does not deduct historical loss',()=>{
 const d=setup(),j=d.jobs[0],s=j.steps[0]
 j.logs.push({date:'۱۴۰۳/۱۲/۳۰',shift:'صبح',stage:'دوخت',cause:'برق',off:'11:00',on:'12:00',stop:15})
 assert.equal(duration('11:00','12:00'),60)
 assert.equal(duration('23:00','01:00'),120)
 assert.equal(surveyPlan(d).rows[0].withPower.daily,500)
 s.power=null
 assert.equal(surveyPlan(d).rows[0].withPower,null)
 s.power=15
 j.actual.push({date:'۱۴۰۳/۱۲/۲۹',good:490,waste:10,comparable:true})
 const r=surveyPlan(d).rows[0]
 assert.equal(r.normal.daily,490)
 assert.equal(r.withPower.daily,437)
 assert.match(r.tips.join(' '),/چندمهارته/)
 assert.match(r.tips.join(' '),/ضایعات/)
 j.actual[0].good=0
 assert.equal(surveyPlan(d).rows[0].normal.daily,0)
 j.actual.push({date:'1403/12/29',good:1})
 assert.ok(surveyPlan(d).reason)
})
test('holiday and year crossing cover seven days, month stays independent',()=>{
 const d=setup()
 d.start='1404/12/29'
 for(const j of d.jobs)j.days=weekDates(d.start).slice(1)
 assert.deepEqual(surveyPlan(d).rows[0].normal,{daily:500,weekly:2500,monthly:0})
})
test('encrypted local file roundtrip, incorrect passphrase rejected',async()=>{
 const d=setup(),pass='example password only'
 const file=await saveLocal(d,pass)
 assert.deepEqual(await openLocal(file,pass),d)
 await assert.rejects(openLocal(file,'other passphrase'))
})

test('Tehran weekly closure excludes Thursdays and Fridays, including Dey',()=>{
 assert.equal(isSabaHoliday('1405/10/03'),true)
 assert.equal(isSabaHoliday('1405/10/04'),true)
 assert.equal(isSabaHoliday('1405/10/05'),false)
 assert.equal(monthDates('1405/10/01').filter(d=>!isSabaHoliday(d)).length,22)
 const d=setup();d.start='1405/10/01';for(const j of d.jobs)j.days=monthDates(d.start)
 const r=surveyPlan(d).rows[0];assert.equal(r.days,22);assert.equal(r.normal.monthly,11000)
})
