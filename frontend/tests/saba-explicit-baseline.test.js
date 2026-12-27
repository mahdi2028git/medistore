import test from 'node:test'
import assert from 'node:assert/strict'
import {computeOrderPlan,orderTarget} from '../shared/saba-order-plan.mjs'
import {manualBaselineSheets} from '../shared/saba-manual-baseline-export.mjs'
import {publicProductionPlan} from '../shared/saba-public-production-export.mjs'
import {readFileSync} from 'node:fs'
test('explicit month baseline suppresses legacy regular historical forecast but preserves confirmed order and evidence',()=>{
 const history=[{code:'4010001',unit:'ست',month:'1405/09',quantity:1000,workdays:20,orderCount:1}]
 const r={code:'4010001',name:'ست',unit:'ست'}
 const p=computeOrderPlan({from:'1405/10/01',closed:[],manualBaseline:true,rows:[r]},'1405/10/01',history)
 assert.equal(p.result[0].demand.target,null);assert.ok(p.result[0].demand.prior);assert.ok(p.result[0].byDay.every(d=>d.finish===null))
 assert.equal(orderTarget({...r,manualBaseline:true,submitted:true,regular:20,special:5,freeFinished:0},history,19).target,25)
 assert.equal(orderTarget({...r,manualBaseline:true,manualTarget:100},history,19).target,100)
 const exact=orderTarget({...r,manualBaseline:true,manualTarget:100,programDemand:125},history,19);assert.equal(exact.target,100);assert.equal(exact.commercialTarget,125);assert.equal(exact.manualRisk,true)
 assert.equal(orderTarget({...r,manualTarget:100,programDemand:125},history,19).target,125)
 assert.ok(orderTarget(r,history,19).target>0)
})
test('baseline export only saved active and planning rows, ignoring historical/demand overlay; all periods sum exactly',()=>{
 const state={revision:1,month:'1405/10',shop:'1',closed:['1405/10/01'],rows:[{code:'4010001',name:'ست',unit:'ست',quantity:100}],heldTargets:[{code:'3040021',name:'شان',unit:'عدد',quantity:200}],effective:[{code:'4010001',unit:'ست',quantity:999}],recurringOutsideTargets:[{code:'3010002',unit:'عدد',quantity:500}],progressEvents:[{code:'4010001',unit:'ست',date:'1405/10/05',quantity:20}]}
 const sheets=manualBaselineSheets({state,month:state.month,shop:'1',today:'1405/10/06'}),monthly=sheets.find(s=>s.name==='اهداف ماهانه').rows
 assert.deepEqual(monthly.slice(1).map(r=>[r[0],r[3],r[4]]),[['4010001',100,20],['3040021',200,'ثبت نشده']])
 for(const name of ['اهداف هفتگی','اهداف دهه‌ها','اهداف روزانه']){const rows=sheets.find(s=>s.name===name).rows.slice(1);assert.equal(rows.filter(r=>r[1]==='4010001').reduce((n,r)=>n+r[4],0),100);assert.equal(rows.filter(r=>r[1]==='3040021').reduce((n,r)=>n+r[4],0),200)}
})
test('capacity-only historical public export can suppress all historical target proposals',()=>{
 const snapshot={rows:[{workshop:'1',date:'1405/09/01',actualTotals:[{stage:'set',unit:'ست',quantity:10}]},{workshop:'1',date:'1405/09/02',actualTotals:[{stage:'set',unit:'ست',quantity:20}]}]}
 const result=publicProductionPlan({snapshot,shop:'1',month:'1405/10',today:'1405/10/06',workingDays:['1405/10/05','1405/10/06'],suppressProposals:true})
 for(const row of result.find(s=>s.name==='روزانه').rows.slice(1))assert.equal(row[3],'ثبت نشده')
})
test('calendar disables legacy fallback and uses scoped baseline for export',()=>{
 const source=readFileSync(new URL('../components/SabaOrderPlan.vue',import.meta.url),'utf8')
 assert.match(source,/allowLegacyForecast\.value&&!plan\.value\.historyInitialized/)
 assert.match(source,/if\(explicitBaseline\.value\).*manualBaselineSheets/)
 assert.match(source,/SabaForecastPlan v-if="allowLegacyForecast/)
 const card=readFileSync(new URL('../components/SabaScopedProductTargets.vue',import.meta.url),'utf8')
 assert.doesNotMatch(card,/quantity:state\.value\.effective/)
})
