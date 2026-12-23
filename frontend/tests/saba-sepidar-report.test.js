import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeFormulaSnapshot,normalizeSimpleCut,reconcileSimpleCut,formulaProductChoices,operatorRow} from '../shared/saba-sepidar-report.mjs'
const f={shop:'1',station:'11',productCode:'2000009',materialCode:'1000009',formulaCode:'x1',formulaId:'x1',version:'1',baseQty:2,materialQty:2.5}
const row={workshop:'1',station:'11',unit:'عدد',productCode:f.productCode,materialCode:null,deliveredCount:8,netFabricMeters:10,wasteMeters:0.54,cutLengthMeters:10.54,cutLengths:1}
test('real net, waste, lay and count remain independent; formula equivalent is calculated not rounded',()=>{
 const r=normalizeSimpleCut(row),result=reconcileSimpleCut({...row,...r},normalizeFormulaSnapshot([f]))
 assert.equal(r.deliveredCount,8);assert.equal(r.consumedMeters,10.54);assert.equal(r.netFabricMeters,10);assert.equal(r.layMeters,10.54);assert.equal(result.materialEquivalent,8.432);assert.equal(result.actualVsStandardMeters,0);assert.equal(result.materialCode,f.materialCode)
 assert.equal(normalizeSimpleCut({...row,wasteMeters:null}),null)
})
test('ambiguity and missing formula never invent numbers or prevent reporting',()=>{
 const r={...row,...normalizeSimpleCut(row)},bad={...f,formulaId:'x2',materialQty:3}
 const q=reconcileSimpleCut(r,normalizeFormulaSnapshot([f,bad]));assert.equal(q.formulaStatus,'ambiguous');assert.equal(q.materialEquivalent,null)
 assert.equal(reconcileSimpleCut(r,[]).formulaStatus,'unavailable')
 assert.equal(reconcileSimpleCut(r,normalizeFormulaSnapshot([f,{...f,formulaId:'x3'}])).formulaStatus,'matched')
 assert.equal(reconcileSimpleCut({...r,materialCode:'1000099'},normalizeFormulaSnapshot([f])).formulaStatus,'unavailable')
 assert.throws(()=>normalizeFormulaSnapshot([f,f]))
 assert.equal(formulaProductChoices(normalizeFormulaSnapshot([f]),['2']).length,0)
 assert.deepEqual(Object.keys(formulaProductChoices(normalizeFormulaSnapshot([f]),['1'])[0]).sort(),['materials','productCode','station','workshop'])
 assert.equal(operatorRow({...q,expectedNetMeters:10,formulaReferences:['secret']},false).expectedNetMeters,undefined)
})
