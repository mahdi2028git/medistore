import test from 'node:test'
import assert from 'node:assert/strict'
import {computeOrderPlan,receiptCapacityRange,previousMonths} from '../shared/saba-order-plan.mjs'
const row={code:'4010001',name:'ست',unit:'ست'}
const rec=(month,quantity,workdays)=>({...row,month,quantity,workdays,orderCount:1,asOf:'1405/09/29'})
test('normalizes preceding three observed order months by workdays without missing-as-zero',()=>{
 const history=[rec('1405/09',100,10),rec('1405/08',200,20),rec('1405/07',60,10)]
 assert.deepEqual(previousMonths('1405/10'),['1405/09','1405/08','1405/07'])
 const p=computeOrderPlan({rows:[row],from:'1405/10/05',closed:[]},'1405/10/01',history).result[0]
 assert.equal(p.demand.target,164);assert.equal(p.demand.prior.monthCount,3)
 assert.equal(p.cut,null);assert.equal(p.suggestedCut,164)
 assert.equal(p.byDay.reduce((n,x)=>n+x.cutSuggested,0),164);assert.equal(p.readyForReview,false)
 const missing=computeOrderPlan({rows:[row],from:'1405/10/05',closed:[]},'1405/10/01',[history[0]]).result[0]
 assert.equal(missing.demand.target,190);assert.equal(missing.demand.prior.monthCount,1)
 const commercial=computeOrderPlan({rows:[{...row,regular:20,special:0,submitted:true,freeFinished:0}],from:'1405/10/05',closed:[]},'1405/10/01',history).result[0]
 assert.equal(commercial.demand.target,20)
})
test('receipt rate range is provisional and bound by verified shared capacity, never invented from one month',()=>{
 const receipts=[rec('1405/09',100,10),rec('1405/08',120,20)]
 const r=receiptCapacityRange(row,receipts,19,150)
 assert.equal(r.minimum,114);assert.equal(r.maximum,150);assert.equal(r.monthCount,2);assert.equal(r.provisional,true)
 assert.equal(receiptCapacityRange(row,[receipts[0]],19).maximum,null)
 assert.equal(receiptCapacityRange({...row,unit:'عدد'},receipts,19).minimum,null)
})
