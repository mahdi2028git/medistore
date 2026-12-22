import test from 'node:test'
import assert from 'node:assert/strict'
import {validateProductionSnapshot,summarizeProduction,mayReviewSaba} from '../shared/saba-production-review.mjs'
const row={workshop:'1',stream:'رسید',sku:'sample',name:'نمونه',month:'1405-09',unit:'عدد',quantity:3}
const base={schema:1,company:'saba',asOf:'1405/09/29',production:[row]}
test('company, duplicate, quantity and null guards',()=>{
 assert.throws(()=>validateProductionSnapshot({...base,company:'mihan'}))
 assert.throws(()=>validateProductionSnapshot({...base,production:[row,row]}))
 assert.throws(()=>validateProductionSnapshot({...base,production:[{...row,quantity:null}]}))
 assert.throws(()=>validateProductionSnapshot({...base,production:[{...row,quantity:-1}]}))
 const s=validateProductionSnapshot({...base,forecasts:[{...row,month:'1405-10',quantity:null}]})
 assert.equal(s.forecasts[0].quantity,null)
})
test('workshops and units are not mixed and unknown does not become observed zero',()=>{
 const s=validateProductionSnapshot({...base,production:[row,{...row,workshop:'2'},{...row,unit:'ست'}]})
 assert.equal(summarizeProduction(s.production).length,3)
 assert.equal(summarizeProduction([{...row,quantity:null}])[0].unknown,1)
})
test('only active explicit Saba planning manager',()=>{
 for(const a of [{admin:true,status:'admin'}, {status:'pending',user:{id:1}}, {status:'revoked',user:{id:1}}, {status:'active'}])assert.equal(mayReviewSaba(a,'planning_manager'),false)
 assert.equal(mayReviewSaba({status:'active',user:{id:1}},'ordinary'),false)
 assert.equal(mayReviewSaba({status:'active',user:{id:1}},'planning_manager'),true)
})
