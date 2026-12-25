import test from 'node:test'
import assert from 'node:assert/strict'
import {productDailyCapacity} from '../shared/saba-product-daily-capacity.mjs'
import {workshopNominalCapacity} from '../shared/saba-workshop-capacity-summary.mjs'
const scope={shop:'1',from:'1405/09/01',through:'1405/10/05',today:'1405/10/05',closed:['1405/10/01']}
const row=(id,date,quantity,changes={})=>({id,date,quantity,workshop:'1',code:'4010001',unit:'ست',stage:'finished',source:'history',status:'recorded',...changes})
test('actual workshop mean uses same-day totals, not sum of individual model means, and units stay separate',()=>{
 const rows=[row('a','1405/09/01',100),row('b','1405/09/01',200,{code:'4010002'}),row('c','1405/09/02',100),row('d','1405/09/01',50,{code:'3010001',unit:'عدد'}),row('e','1405/09/02',150,{code:'3010001',unit:'عدد'}),row('f','1405/10/05',0),row('g','1405/10/05',999,{stage:'cut'})]
 const w=productDailyCapacity(rows,scope).workshopDaily
 assert.deepEqual(w.historical.map(r=>[r.unit,r.observedDays,r.mean]),[['ست',2,200],['عدد',2,100]])
 assert.deepEqual(w.actual,[{unit:'ست',quantity:0,partial:false}])
 assert.equal(w.working,true)
 const missing=productDailyCapacity(rows.slice(0,5),scope).workshopDaily
 assert.deepEqual(missing.actual,[])
})
test('overlapping unlinked live sources exclude incomplete workshop day instead of mixing or undercounting',()=>{
 const rows=[row('a','1405/09/01',100),row('b','1405/09/01',20,{code:'4010002',source:'inbox',status:'approved'}),row('c','1405/09/01',20,{code:'4010002',source:'website',status:'approved'}),row('d','1405/09/02',200),row('e','1405/10/05',50,{source:'inbox',status:'approved'}),row('f','1405/10/05',40,{source:'website',status:'approved'})]
 const w=productDailyCapacity(rows,scope).workshopDaily
 assert.equal(w.historical[0].observedDays,1);assert.equal(w.historical[0].mean,null)
 assert.deepEqual(w.actual,[{unit:'ست',quantity:null,partial:true}]);assert.equal(w.actualPartial,true)
})
test('authoritative output actually recorded on a closed day is shown today but not historical capacity',()=>{
 const w=productDailyCapacity([row('a','1405/09/01',100),row('b','1405/10/02',20)],{...scope,today:'1405/10/02',through:'1405/10/02'}).workshopDaily
 assert.equal(w.working,false);assert.equal(w.actual[0].quantity,20);assert.equal(w.historical[0].observedDays,1)
})
test('nominal per-product ideal scenarios never become a workshop total; W1 conditional station ceiling is not allocation',()=>{
 const empty=workshopNominalCapacity('1',480,[])
 assert.equal(empty.workshopQuantity,null);assert.equal(empty.allocationKnown,false);assert.equal(empty.conditionalExample.perDay,1152)
 assert.equal(workshopNominalCapacity('2',null,[]).conditionalExample,null)
 const stages=[{stage:'elastic',seconds:25,resources:1},{stage:'sewing',seconds:30,resources:1},{stage:'packing',seconds:45,resources:1}]
 const a=workshopNominalCapacity('1',480,[{code:'4010001',name:'نمونه',unit:'ست',readyCut:true,efficiency:null,stages},{code:'4010002',name:'نمونه دوم',unit:'ست',readyCut:true,efficiency:null,stages}])
 assert.equal(a.workshopQuantity,null);assert.equal(a.scenarios[0].perDay,640);assert.equal(a.scenarios[1].perDay,640);assert.equal(a.conditionalExample,null)
 assert.equal(workshopNominalCapacity('1',null,[{code:'4010001',name:'نمونه',unit:'ست',readyCut:true,efficiency:null,stages}]).scenarios[0].perDay,null)
 assert.equal(workshopNominalCapacity('1',480,[{code:'4010001',unit:'ست',readyCut:true,efficiency:null,stages:stages.slice(0,2)}]).scenarios.length,0)
})
