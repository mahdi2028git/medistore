import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCapacity,capacityReport,completeSetCount} from '../frontend/shared/saba-capacity.mjs'
const log=(good,waste=0,stop=0)=>({day:3,shift:1,minutes:480,stop,good,waste})
const row=()=>({workshop:'1',month:'1405-09',product:'گان بیمار تک',confirmed:true,unit:'single',steps:[{name:'برش',plan:4800,logs:[log(120)]},{name:'دوخت',plan:4800,logs:[log(100,20)]}]})
test('observed sewing rate, downstream losses and bottleneck',()=>{
 const r=capacityReport(normalizeCapacity(row()))
 assert.equal(r.stages[1].dayRate,100)
 assert.equal(r.stages[0].finalLimit,1000)
 assert.equal(r.capacity,1000)
 assert.equal(r.bottleneck,'برش')
})
test('downtime subtracted only on actual, plan already net; no double scrap',()=>{
 const x=row();x.steps=[{name:'دوخت',plan:4500,logs:[log(75,25,30)]}]
 const r=capacityReport(normalizeCapacity(x))
 assert.equal(r.stages[0].dayRate,80)
 assert.equal(r.capacity,750)
})
test('missing route and missing measurements are not zero',()=>{
 const x=row();x.confirmed=false;assert.equal(capacityReport(normalizeCapacity(x)).capacity,null)
 x.confirmed=true;x.steps[1].logs=[];assert.equal(capacityReport(normalizeCapacity(x)).capacity,null)
})
test('invalid input and duplicate shift rejected',()=>{
 const x=row();x.steps[0].logs.push(log(100));assert.equal(normalizeCapacity(x),null)
 x.steps[0].logs=[log(100,0,480)];assert.equal(normalizeCapacity(x),null)
})
test('explicit zero planned capacity distinct from blank',()=>{
 const x=row();x.steps[0].plan=0;assert.equal(capacityReport(normalizeCapacity(x)).capacity,0)
 x.steps[0].plan=null;assert.equal(capacityReport(normalizeCapacity(x)).capacity,null)
})
test('complete kits use the limiting component, not the sum of pieces',()=>{
 assert.equal(completeSetCount([{perSet:1,good:1000},{perSet:1,good:600},{perSet:1,good:400}]),400)
 assert.equal(completeSetCount([{perSet:2,good:17},{perSet:1,good:40}]),8)
 assert.equal(completeSetCount([{perSet:1,good:0}]),0)
 assert.equal(completeSetCount([{perSet:1,good:null}]),null)
 assert.equal(completeSetCount([{perSet:0,good:12}]),null)
})
test('legacy reports must identify the unit before showing capacity',()=>{
 const x=row();delete x.unit
 assert.equal(capacityReport(normalizeCapacity(x)).capacity,null)
 assert.equal(normalizeCapacity(x).steps[0].logs[0].good,120)
})
test('set report never reuses historical piece counts as set counts',()=>{
 const x=row();x.unit='set';x.steps[0].plan=480;x.steps[1].plan=480
 x.steps[0].logs=[log(2000)];x.steps[1].logs=[log(1400)]
 assert.equal(normalizeCapacity(x),null)
 assert.equal(capacityReport(x).capacity,null)
 Object.assign(x.steps[0].logs[0],{goodSets:400,wasteSets:0})
 Object.assign(x.steps[1].logs[0],{goodSets:1400,wasteSets:0})
 const n=normalizeCapacity(x)
 assert.equal(n.steps[0].logs[0].good,2000)
 assert.equal(capacityReport(n).capacity,400)
 assert.equal(capacityReport(n).bottleneck,'برش')
})
