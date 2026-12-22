import test from 'node:test'
import assert from 'node:assert/strict'
import {cutAccess,validateCutRow,cutCheck,stationAccess,validateStationRow,normalizeStored} from '../shared/saba-cutting.mjs'
const row={id:'12345678-1234-1234-1234-123456789abc',workshop:'1',station:'11',date:'1405/10/01',productCode:'CUT-1',materialCode:'',cutCount:42,consumedMeters:9.25,wasteMeters:0.25,cutLengths:5,rollCount:2,rollMeters:5,variableRollMeters:[]}
test('cutting only with valid negative/decimal/integer boundaries and optional material',()=>{
 const r=validateCutRow(row,'1405/10/01');assert.equal(r.materialCode,null);assert.equal(r.cutCount,42);assert.equal(r.consumedMeters,9.25)
 for(const bad of [{station:'13'},{workshop:'2'},{cutCount:-1},{cutLengths:1.5},{wasteMeters:1.0001},{consumedMeters:null},{date:'1405/10/02'},{rollCount:1.5},{productCode:''}])assert.equal(validateCutRow({...row,...bad},'1405/10/01'),null)
})
test('variable rolls preserve actual usage and mismatches are flagged',()=>{
 const r=validateCutRow({...row,rollMeters:null,variableRollMeters:[5,5.5]},'1405/10/01');assert.equal(r.consumedMeters,9.25);assert.equal(cutCheck(r).rollTotal,10.5);assert.ok(cutCheck(r).flags.length)
 assert.ok(cutCheck({...r,rollCount:3}).flags.some(x=>x.includes('تعداد طاقه')))
 assert.ok(cutCheck({...r,wasteMeters:12}).flags.some(x=>x.includes('ضایعات')))
})
test('Saba role and workshop isolate records',()=>{
 assert.deepEqual(cutAccess({admin:true,status:'admin'},'planning_manager','workshop1'),{read:false,write:false,team:false})
 assert.equal(cutAccess({status:'pending',user:{id:4}},'workshop_lead','workshop1').read,false)
 assert.equal(cutAccess({status:'active',user:{id:4}},'ordinary','workshop2').read,false)
 assert.deepEqual(cutAccess({status:'active',user:{id:4}},'ordinary','workshop1'),{read:true,write:true,team:false})
 assert.equal(cutAccess({status:'active',user:{id:4}},'workshop_lead','workshop1').team,true)
 assert.equal(cutAccess({status:'active',user:{id:4}},'planning_manager','office').team,true)
})

test('unified workshop and station rules, explicit source and packing approval separation',()=>{
 const member={status:'active',user:{id:1}},lead=stationAccess(member,'workshop_lead','workshop2')
 const mgr=stationAccess(member,'planning_manager','office')
 const r={...row,workshop:'2',station:'32',reportReference:'دفتر-۲/۱',unit:'عدد',recordType:'handoff',deliveredCount:18,approvedCount:null,cutLengths:null,rollCount:null,rollMeters:null,consumedMeters:null,wasteMeters:null}
 assert.equal(validateStationRow(r,'1405/10/01',lead).deliveredCount,18)
 assert.equal(validateStationRow({...r,station:'11'},'1405/10/01',lead),null)
 assert.equal(validateStationRow({...r,station:'33',workshop:'1'},'1405/10/01',mgr),null)
 assert.equal(validateStationRow({...r,station:'2'},'1405/10/01',mgr),null)
 assert.equal(validateStationRow({...r,reportReference:''},'1405/10/01',lead),null)
 const a={...r,station:'33',recordType:'packing-approval',deliveredCount:null,approvedCount:18}
 assert.equal(validateStationRow(a,'1405/10/01',lead).approvedCount,18)
 assert.equal(validateStationRow(a,'1405/10/01',lead).confirmedByLead,true)
 assert.equal(validateStationRow({...a,station:'32'},'1405/10/01',lead),null)
 assert.equal(validateStationRow(a,'1405/10/01',stationAccess(member,'ordinary','workshop2')),null)
 assert.equal(validateStationRow({...a,deliveredCount:18},'1405/10/01',lead),null)
 assert.equal(normalizeStored({cutCount:4}).approvedCount,null)
})
