import test from 'node:test'
import assert from 'node:assert/strict'
import {capacityMidpoint,publicProposedMetrics} from '../shared/saba-public-proposed-goal.mjs'
const days=['1405/10/01','1405/10/05','1405/10/06'],today='1405/10/04'
const ranges=[{stage:'cut',unit:'عدد',days:[{date:'1405/08/02',quantity:100},{date:'1405/08/03',quantity:200},{date:'1405/09/01',quantity:300},{date:'1405/09/02',quantity:600}]},{stage:'set',unit:'ست',days:[{date:'1405/08/01',quantity:10}]}]
test('proposed goal is midpoint of lower/upper half means, not median or maximum',()=>{
 assert.equal(capacityMidpoint(2703.25,11323.625),7013);assert.equal(capacityMidpoint(942.857,1907.143),1425);assert.equal(capacityMidpoint(null,100),null)
 const r=publicProposedMetrics('1405/10','cut','1405/10/05','1405/10/05',today,today,days,ranges)[0]
 assert.equal(r.target.total,300);assert.equal(r.actual.total,null);assert.equal(r.provisional,true);assert.equal(r.remaining,null)
 assert.deepEqual(publicProposedMetrics('1405/10','cut','1405/10/04','1405/10/04',today,today,days,ranges),[])
 assert.deepEqual(publicProposedMetrics('1405/10','set','1405/10/05','1405/10/05',today,today,days,ranges),[])
})
test('period goal midpoint is computed on prior period totals, actual independent, no historic forecast',()=>{
 const actual=[{unit:'عدد',actual:{total:120,known:1,complete:false}}]
 const r=publicProposedMetrics('1405/10','cut','1405/10/01','1405/10/10','1405/10/05','1405/10/05',days,ranges,actual,'1')[0]
 assert.equal(r.target.total,600);assert.equal(r.targetElapsed.total,400);assert.equal(r.actual.total,120)
 assert.equal(r.variance,null);assert.deepEqual(publicProposedMetrics('1405/09','cut','1405/09/01','1405/09/30','1405/09/29',today,days,ranges,actual,'month'),actual)
})
