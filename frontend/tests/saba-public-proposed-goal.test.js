import test from 'node:test'
import assert from 'node:assert/strict'
import {capacityUpperTarget,publicProposedMetrics,dailyCapacityTargets} from '../shared/saba-public-proposed-goal.mjs'
const days=['1405/10/01','1405/10/05','1405/10/06'],today='1405/10/04'
const ranges=[{stage:'cut',unit:'عدد',days:[{date:'1405/08/02',quantity:100},{date:'1405/08/03',quantity:200},{date:'1405/09/01',quantity:300},{date:'1405/09/02',quantity:600}]},{stage:'set',unit:'ست',days:[{date:'1405/08/01',quantity:10}]}]
test('proposed goal is upper-half mean, not median or raw maximum',()=>{
 assert.equal(capacityUpperTarget(2703.25,11323.625),11324);assert.equal(capacityUpperTarget(942.857,1907.143),1907);assert.equal(capacityUpperTarget(null,100),null)
 const r=publicProposedMetrics('1405/10','cut','1405/10/05','1405/10/05',today,today,days,ranges)[0]
 assert.equal(r.target.total,450);assert.equal(r.actual.total,null);assert.equal(r.provisional,true);assert.equal(r.remaining,null)
 assert.deepEqual(publicProposedMetrics('1405/10','cut','1405/10/04','1405/10/04',today,today,days,ranges),[])
 assert.deepEqual(publicProposedMetrics('1405/10','set','1405/10/05','1405/10/05',today,today,days,ranges),[])
})
test('period goal upper-half mean is computed on prior period totals, actual independent, no historic forecast',()=>{
 const actual=[{unit:'عدد',actual:{total:120,known:1,complete:false}}]
 const r=publicProposedMetrics('1405/10','cut','1405/10/01','1405/10/10','1405/10/05','1405/10/05',days,ranges,actual,'1')[0]
 assert.equal(r.target.total,900);assert.equal(r.targetElapsed.total,600);assert.equal(r.actual.total,120)
 assert.equal(r.variance,null);assert.deepEqual(publicProposedMetrics('1405/09','cut','1405/09/01','1405/09/30','1405/09/29',today,days,ranges,actual,'month'),actual)
})

test('selected future working day directly derives goal from displayed stage capacity, no measured production imputed',()=>{
 const cap=[{unit:'عدد',minimum:2703.25,maximum:11323.625}]
 const goal=dailyCapacityTargets(cap,[],{elapsed:false})[0]
 assert.equal(goal.target.total,11324);assert.equal(goal.actual.total,null);assert.equal(goal.provisional,true)
 assert.deepEqual(dailyCapacityTargets(cap,[],{closed:true}),[]);assert.deepEqual(dailyCapacityTargets(cap,[],{historical:true}),[])
 const approved=[{unit:'عدد',target:{total:0},provisional:false}];assert.deepEqual(dailyCapacityTargets(cap,approved),approved)
})
