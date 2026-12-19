import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCapacity,capacityReport} from '../frontend/shared/saba-capacity.mjs'
const log=(good,waste=0,stop=0)=>({day:3,shift:1,minutes:480,stop,good,waste})
const row=()=>({workshop:'1',month:'1405-09',product:'گان بیمار تک',confirmed:true,steps:[{name:'برش',plan:4800,logs:[log(120)]},{name:'دوخت',plan:4800,logs:[log(100,20)]}]})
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
