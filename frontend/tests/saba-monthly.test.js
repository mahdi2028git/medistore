import test from 'node:test'
import assert from 'node:assert/strict'
import {pipeline,computeMonth,observations} from '../shared/saba-monthly.mjs'
import {withDays,sku,dayProblem} from '../shared/saba-day.mjs'
const j={name:'گان نمونه',shop:'1',code:'0001',unit:'عدد',target:300,batch:100,due:'1405/01/02',routeConfirmed:true,actual:[],logs:[],estimate:300,present:3,active:3,material:'کافی',cutsOK:true,cutSource:'کارگاه',cuts:[{minutes:45}],flow:['برش','دوخت','بسته‌بندی'].map((name,i)=>({name,before:String(i),time:[15,30,10][i],people:1,machines:1,team:'p'+i,machine:'m'+i}))}
test('independent lots, resource overlap, incomplete dependencies and branches',()=>{
 const a=pipeline(j,450)
 assert.equal(a.total,115);assert.equal(a.serial,165);assert.equal(a.bottleneck,'دوخت')
 assert.deepEqual([1,2,3].map(a.ready),[55,85,115])
 for(const k of ['team','machine']){
  const b=structuredClone(j);b.flow[1][k]=b.flow[0][k]
  assert.equal(pipeline(b,450).total,165)
  b.flow[1][k]=''
  assert.equal(pipeline(b,450).total,undefined)
 }
 assert.ok(pipeline({...j,branch:true},450).reason)
 const b=structuredClone(j);delete b.flow[2].before
 assert.ok(pipeline(b,450).reason)
})
test('workshop calendar and power, daily zero, actual handoffs do not increase final units',()=>{
 const d={start:'1405/01/01',days:['1405/01/02','1405/01/03'],minutes:145,power:30,checked:true,jobs:[j]}
 const row=computeMonth(d).result[0]
 assert.equal(row.daily,300);assert.equal(row.shortage,0);assert.equal(row.schedule[0].date,j.due)
 assert.equal(computeMonth({...d,power:null}).result[0].daily,null)
 const day={shop:'1',date:'1405/01/01',final:true,rows:[{key:sku(j),good:0,comparable:true,unit:'عدد'}],logs:[{key:sku(j),handoff:100,handoffUnit:'قطعه',shift:'صبح',stage:'برش',cause:'بدون توقف',stop:0}]}
 assert.equal(dayProblem(day),'')
 const item=withDays({daily:{day},jobs:[j]}).jobs[0]
 assert.equal(observations(item).mean,0)
 assert.equal(item.logs[0].handoff,100)
})
test('fixed weekly holidays never receive planned volume',()=>{
 const d={start:'1405/10/01',days:['1405/10/03','1405/10/04','1405/10/05'],minutes:145,power:30,checked:true,jobs:[{...j,due:'1405/10/05'}]}
 const row=computeMonth(d).result[0]
 assert.equal(row.month,300);assert.deepEqual(row.schedule,[{date:'1405/10/05',qty:300}])
})
