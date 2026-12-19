import test from 'node:test'
import assert from 'node:assert/strict'
import {cutResult,profile,saveLocal,openCut} from '../public/saba-cut.mjs'
import {cutting} from '../public/saba-customer.mjs'
const model={shop:1,code:'00123',basis:'عدد'}
const row={name:'قطعه گان نمونه',each:2,layout:4,layers:5,minutes:2,waste:0,length:30,width:10}
test('pieces, actual layout times layers, extra scrap once, no direct yield override',()=>{
 const a=cutting({...row,yield:99},100)
 assert.deepEqual([a.pieces,a.required,a.yield,a.passes,a.minutes],[200,200,20,10,20])
 const b=cutResult({...row,waste:1},100)
 assert.deepEqual([b.required,b.passes,b.minutes],[201,11,22])
 for(const k of ['each','layers','layout','waste'])assert.equal(cutting({...row,[k]:null},100).passes,null)
 assert.equal(cutResult({...row,minutes:null},100).minutes,null)
 assert.equal(cutResult({...row,minutes:null},100).passes,10)
 assert.equal(cutting({...row,layers:0},100).passes,null)
})
test('local profile is bound to company file type, workshop, exact code, and unit',async()=>{
 const key='fixture key only 123'
 const payload=profile(model,[row],100,'کارگاه')
 const file=await saveLocal(payload,key)
 assert.deepEqual(await openCut(file,key,model),payload)
 for(const other of [{shop:2},{code:'123'},{basis:'ست'}])await assert.rejects(openCut(file,key,{...model,...other}))
 await assert.rejects(openCut(file,'other key not valid',model))
 await assert.rejects(openCut(await saveLocal({...payload,type:'other'},key),key,model))
 for(const bad of [{name:'=1+2'},{each:'=1+2'},{layers:-1},{script:'text'}])
  assert.throws(()=>profile(model,[{...row,...bad}],100,'کارگاه'))
 assert.throws(()=>profile(model,[row,row],100,'کارگاه'))
})
import {dayProblem} from '../shared/saba-day.mjs'
test('shift staff and machine counts may be blank or zero, never negative',()=>{
 const d={shop:'1',date:'1405/01/01',rows:[{key:'a',good:0,unit:'عدد'}],logs:[{key:'a',shift:'صبح',stage:'برش',cause:'بدون توقف',stop:0,peopleCount:2,machineCount:0}]}
 assert.equal(dayProblem(d),'')
 d.logs[0].machineCount=-1
 assert.ok(dayProblem(d))
})
