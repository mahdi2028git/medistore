import test from 'node:test'
import assert from 'node:assert/strict'
import {publicProposedMetrics,publicProposedOrderBaseline} from '../shared/saba-public-proposed-goal.mjs'
const days=['1405/10/01','1405/10/05','1405/10/06']
test('Dey public working day forecast is marked provisional, never invents actual',()=>{
 const r=publicProposedMetrics('1405/10','1','cut','1405/10/05','1405/10/05','1405/10/04',days)[0]
 assert.equal(r.target.total,4901);assert.equal(r.actual.total,null);assert.equal(r.provisional,true);assert.equal(r.remaining,null)
 assert.deepEqual(publicProposedMetrics('1405/10','1','cut','1405/10/04','1405/10/04','1405/10/04',days),[])
})
test('period goal sums working days only, keeps actual independent, no historic forecast',()=>{
 const actual=[{unit:'ست',actual:{total:120,known:1,complete:false}}]
 const r=publicProposedMetrics('1405/10','1','set','1405/10/01','1405/10/10','1405/10/05',days,actual)[0]
 assert.equal(r.target.total,1785);assert.equal(r.targetElapsed.total,1190);assert.equal(r.actual.total,120)
 assert.equal(r.variance,null);assert.deepEqual(publicProposedMetrics('1405/09','1','set','1405/09/01','1405/09/30','1405/09/29',days,actual),actual)
 assert.equal(publicProposedMetrics('1405/10','2','intermediate','1405/10/05','1405/10/05',null,days)[0].target.total,38)
 assert.ok(publicProposedOrderBaseline.rates.every(r=>Object.keys(r).every(k=>['workshop','stage','unit','daily','months'].includes(k))))
})
