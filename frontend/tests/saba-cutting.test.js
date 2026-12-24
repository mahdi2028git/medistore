import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cutAccess,validateCutRow,cutCheck,stationAccess,validateStationRow,normalizeStored,productKind,normalizePacking,grossConsumption,quantityBalance} from '../shared/saba-cutting.mjs'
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
 const a={...r,station:'33',recordType:'packing-approval',deliveredCount:null,approvedCount:null,productGroup:'محصول',packCount:1,unitsPerPack:18,looseConfirmedUnits:null,completeSets:null,components:[]}
 assert.equal(validateStationRow(a,'1405/10/01',lead).approvedCount,18)
 assert.equal(validateStationRow(a,'1405/10/01',lead).confirmedByLead,true)
 assert.equal(validateStationRow({...a,station:'32'},'1405/10/01',lead),null)
 assert.equal(validateStationRow(a,'1405/10/01',stationAccess(member,'ordinary','workshop2')),null)
 assert.equal(validateStationRow({...a,deliveredCount:18},'1405/10/01',lead),null)
 assert.equal(normalizeStored({cutCount:4}).approvedCount,null)
})

test('one pack of 100 drapes is 100 units; reported packaging is not approval',()=>{
 const access={allowed:['1'],approve:true}
 const p={...row,station:'13',reportReference:'case-100',recordType:'packing-approval',unit:'عدد',productCode:'3040001',productGroup:'شان ها',deliveredCount:null,approvedCount:null,packCount:1,unitsPerPack:100,looseConfirmedUnits:null,completeSets:null,components:[]}
 assert.equal(validateStationRow(p,'1405/10/01',access).approvedCount,100)
 assert.equal(validateStationRow({...p,looseConfirmedUnits:2},'1405/10/01',access).approvedCount,102)
 const pending=validateStationRow({...p,recordType:'packing-report'},'1405/10/01',{allowed:['1'],approve:false})
 assert.equal(pending.packedQuantity,100);assert.equal(pending.approvedCount,null)
 assert.equal(validateStationRow(p,'1405/10/01',{allowed:['1'],approve:false}),null)
 assert.equal(validateStationRow({...p,station:'11'},'1405/10/01',access),null)
 assert.equal(productKind('4010001','ست گان ها'),'gown-set')
 assert.equal(productKind('4020001','ست ملحفه ها'),'sheet-set')
 assert.equal(productKind('4010001','غیرست'),'unknown')
})
test('set mode respects counted components and leaves unknown amounts unknown',()=>{
 const r={recordType:'packing-approval',packCount:1,unitsPerPack:10,looseConfirmedUnits:0,completeSets:10,components:[{name:'گان',perSet:1,good:10},{name:'کلاه',perSet:1,good:10},{name:'شلوار',perSet:0,good:0}]}
 assert.equal(normalizePacking(r,'gown-set').packedQuantity,10)
 assert.equal(normalizePacking({...r,completeSets:11},'gown-set'),null)
 assert.equal(normalizePacking({...r,unitsPerPack:11},'gown-set'),null)
 assert.equal(normalizePacking({...r,components:r.components.map(c=>({...c,perSet:null,good:null}))},'gown-set').packedQuantity,10)
 assert.ok(normalizePacking({...r,recordType:'packing-report',unitsPerPack:11},'gown-set').packingFlags.length)
})

test('private endpoint locks historical employee creation and manager audit',()=>{
 const s=readFileSync(new URL('../server/api/planning/saba-cutting.js',import.meta.url),'utf8')
 assert.match(s,/method==='POST'&&row.date!==today/)
 assert.match(s,/method==='PATCH'&&!manager/)
 assert.match(s,/prev.recordType==='packing-approval'/)
 assert.match(s,/saba_station_review_audit/)
 assert.match(s,/previous_payload,new_payload/)
 assert.match(s,/db.batch\(/)
})

test('two product rows in one workshop can independently use different verified stations',()=>{
 const access={allowed:['1'],approve:false}
 const base={...row,reportReference:'row-a',recordType:'handoff',unit:'قطعه',deliveredCount:42,approvedCount:null}
 const first=validateStationRow(base,'1405/10/01',access)
 const second=validateStationRow({...base,id:'12345678-1234-1234-1234-123456789abd',reportReference:'row-b',station:'13',deliveredCount:21,cutLengths:null,rollCount:null,rollMeters:null,consumedMeters:null,wasteMeters:null},'1405/10/01',access)
 assert.equal(first.station,'11')
 assert.equal(second.station,'13')
 assert.equal(validateStationRow({...base,station:'31'},'1405/10/01',access),null)
 const view=readFileSync(new URL('../pages/saba-cutting-daily.vue',import.meta.url),'utf8')
 assert.ok(view.indexOf('۲. ردیف محصول')<view.indexOf('ایستگاه کاری این ردیف محصول'))
 assert.ok(view.indexOf('جستجوی نام یا مدل کالا')>=0)
 assert.ok(view.indexOf('ایستگاه کاری این ردیف محصول')<view.indexOf('جستجوی نام یا مدل کالا'))
 assert.doesNotMatch(view,/جستجوی نام یا کد کالا/)
 assert.match(view,/draft.value=\{\.\.\.blank\(\),workshop:draft.value.workshop\}/)
})

test('holiday report requires explicit exceptional work and never synthesizes an actual row',()=>{
 const s=readFileSync(new URL('../server/api/planning/saba-cutting.js',import.meta.url),'utf8')
 const ui=readFileSync(new URL('../pages/saba-cutting-daily.vue',import.meta.url),'utf8')
 assert.match(s,/holiday&&raw.actualHolidayWork!==true/)
 assert.match(ui,/holiday&&!holidayWork/)
 assert.match(ui,/نبود گزارش به معنای تولید صفر نیست/)
})

test('verified bag cutting warehouse 21 belongs only to workshop 2 and cannot count as finished',()=>{
 const w2={allowed:['2'],approve:true},w1={allowed:['1'],approve:true}
 const b={...row,workshop:'2',station:'21',reportReference:'bag-cut',recordType:'handoff',unit:'قطعه',deliveredCount:42,approvedCount:null,productCode:'4200001'}
 const cut=validateStationRow(b,'1405/10/01',w2)
 assert.equal(cut.station,'21');assert.equal(cut.deliveredCount,42);assert.equal(cut.approvedCount,null);assert.equal(cut.confirmedByLead,false)
 assert.equal(validateStationRow(b,'1405/10/01',w1),null)
 assert.equal(validateStationRow({...b,station:'22',productGroup:'کیف بیمار'},'1405/10/01',w2).approvedCount,null)
 assert.equal(validateStationRow({...b,station:'41',recordType:''},'1405/10/01',w2),null)
 for(const mode of ['packing-report','packing-approval'])assert.equal(validateStationRow({...b,recordType:mode,deliveredCount:null,productGroup:'کیف',packCount:1,unitsPerPack:42,looseConfirmedUnits:null,completeSets:null,components:[]},'1405/10/01',w2),null)
})

test('workshop 2 roll station separates explicit cutting from roll-only packaging',()=>{
 const lead={allowed:['2'],approve:true}
 const b={...row,workshop:'2',station:'41',productCode:'3100001',productGroup:'رول ملحفه',reportReference:'roll-cut',recordType:'handoff',unit:'قطعه',deliveredCount:42,approvedCount:null}
 const cut=validateStationRow(b,'1405/10/01',lead)
 assert.equal(cut.approvedCount,null);assert.equal(cut.deliveredCount,42)
 assert.equal(validateStationRow({...b,recordType:''},'1405/10/01',lead),null)
 const p={...b,recordType:'packing-report',unit:'عدد',deliveredCount:null,packCount:1,unitsPerPack:10,looseConfirmedUnits:null,completeSets:null,components:[]}
 assert.equal(validateStationRow(p,'1405/10/01',lead).packedQuantity,10)
 assert.equal(validateStationRow(p,'1405/10/01',lead).approvedCount,null)
 const a={...p,recordType:'packing-approval'}
 assert.equal(validateStationRow(a,'1405/10/01',lead).approvedCount,10)
 assert.equal(validateStationRow({...a,productCode:'3100002'},'1405/10/01',lead).approvedCount,10)
 assert.equal(validateStationRow({...a,packCount:1,unitsPerPack:1},'1405/10/01',lead).approvedCount,1)
 assert.equal(validateStationRow({...a,unit:'بسته'},'1405/10/01',lead),null)
 for(const wrong of [{productCode:'4200001',productGroup:'کیف بیمار'},{productCode:'3100001',productGroup:'محصول'},{productCode:'3040001',productGroup:'رول ملحفه'},{productCode:'3100999',productGroup:'رول ملحفه'}])assert.equal(validateStationRow({...a,...wrong},'1405/10/01',lead),null)
 assert.equal(validateStationRow(a,'1405/10/01',{allowed:['2'],approve:false}),null)
 assert.equal(validateStationRow(a,'1405/10/01',{allowed:['1'],approve:true}),null)
})

test('internal sewing station 12 is workshop 1 handoff only and not warehouse activation',()=>{
 const lead={allowed:['1'],approve:true}
 const r={...row,station:'12',recordType:'handoff',reportReference:'internal-sewing',unit:'قطعه',deliveredCount:42,approvedCount:null}
 const result=validateStationRow(r,'1405/10/01',lead)
 assert.equal(result.deliveredCount,42);assert.equal(result.approvedCount,null)
 assert.equal(validateStationRow(r,'1405/10/01',{allowed:['2'],approve:true}),null)
 assert.equal(validateStationRow({...r,recordType:'packing-approval',deliveredCount:null,productGroup:'محصول',packCount:1,unitsPerPack:42,looseConfirmedUnits:null,completeSets:null,components:[]},'1405/10/01',lead),null)
})

test('workshop 2 bag sewing and packaging station 22 accepts bag group only',()=>{
 const lead={allowed:['2'],approve:true}
 const b={...row,station:'22',workshop:'2',productCode:'4200001',productGroup:'کیف بیمار',recordType:'handoff',reportReference:'bag-sewn',unit:'قطعه',deliveredCount:42,approvedCount:null}
 assert.equal(validateStationRow(b,'1405/10/01',lead).approvedCount,null)
 const p={...b,recordType:'packing-report',unit:'عدد',deliveredCount:null,packCount:1,unitsPerPack:42,looseConfirmedUnits:null,completeSets:null,components:[]}
 assert.equal(validateStationRow(p,'1405/10/01',lead).approvedCount,null)
 assert.equal(validateStationRow({...p,recordType:'packing-approval'},'1405/10/01',lead).approvedCount,42)
 assert.equal(validateStationRow({...p,recordType:'packing-approval',productCode:'3100001',productGroup:'رول ملحفه'},'1405/10/01',lead),null)
 assert.equal(validateStationRow({...p,recordType:'packing-approval' },'1405/10/01',{allowed:['1'],approve:true}),null)
})
test('independent disposable station 13-W2 has physical warehouse 13 but distinct workshop and row identity',()=>{
 const w1={allowed:['1'],approve:true},w2={allowed:['2'],approve:true}
 const p={...row,workshop:'2',station:'13-W2',productCode:'3040001',productGroup:'شان ها',recordType:'packing-approval',reportReference:'disposable-w2',unit:'عدد',deliveredCount:null,approvedCount:null,packCount:1,unitsPerPack:100,looseConfirmedUnits:null,completeSets:null,components:[]}
 const r=validateStationRow(p,'1405/10/01',w2)
 assert.equal(r.station,'13-W2');assert.equal(r.warehouseCode,'13');assert.equal(r.workshop,'2');assert.equal(r.approvedCount,100)
 assert.equal(validateStationRow(p,'1405/10/01',w1),null)
 const w1row=validateStationRow({...p,workshop:'1',station:'13'},'1405/10/01',w1)
 assert.equal(w1row.station,'13');assert.equal(w1row.workshop,'1');assert.equal(w1row.approvedCount,100)
 for(const wrong of [{productCode:'4200001',productGroup:'کیف بیمار'},{productCode:'3100001',productGroup:'رول ملحفه'},{productCode:'1000001',productGroup:'مواد اولیه'},{productCode:'6010001',productGroup:'ضایعات'}])assert.equal(validateStationRow({...p,...wrong},'1405/10/01',w2),null)
 const pants={...p,productCode:'3020005',productGroup:'شلوارها'}
 assert.equal(validateStationRow(pants,'1405/10/01',w2),null)
 assert.equal(validateStationRow({...pants,recordType:'packing-report'},'1405/10/01',w2),null)
 assert.equal(validateStationRow({...pants,recordType:'handoff',deliveredCount:42},'1405/10/01',w2).approvedCount,null)
 for(const station of ['1','3'])assert.equal(validateStationRow({...p,station},'1405/10/01',w2),null)
 assert.equal(validateStationRow({...p,recordType:'handoff',deliveredCount:42},'1405/10/01',w2).approvedCount,null)
})

test('cutting fabric balance computes net independently of delivered pieces and total waste',()=>{
 const worker={allowed:['1'],approve:false}
 const b={...row,recordType:'handoff',reportReference:'fabric-example',unit:'قطعه',deliveredCount:8199,approvedCount:null,cutBalanceVersion:1,cutLengths:2,cutLengthMeters:90,rollCount:2,rollMeters:100,variableRollMeters:[],returnedMeters:20,outsideWasteMeters:null,wasteMeters:5,consumedMeters:null}
 const cut=validateStationRow(b,'1405/10/01',worker),check=cutCheck(cut)
 assert.equal(cut.deliveredCount,8199);assert.equal(cut.cutLengths,2);assert.equal(cut.consumedMeters,180);assert.equal(cut.consumptionSource,'derived')
 assert.equal(check.rollTotal,200);assert.equal(check.theoreticalMeters,180);assert.equal(check.theoreticalGrossMeters,null);assert.equal(check.netFabricMeters,180);assert.equal(check.balanceDifferenceMeters,0);assert.equal(cut.wasteMeters,5);assert.equal(check.flags.length,0)
 const reconciled=validateStationRow({...b,cutLengthMeters:89,outsideWasteMeters:2},'1405/10/01',worker),g=cutCheck(reconciled)
 assert.equal(g.theoreticalMeters,178);assert.equal(g.theoreticalGrossMeters,180);assert.equal(g.balanceDifferenceMeters,0);assert.equal(g.flags.length,0)
 const mismatched=validateStationRow({...b,consumedMeters:175,cutLengthMeters:89},'1405/10/01',worker),m=cutCheck(mismatched)
 assert.equal(mismatched.manualConsumedMeters,175);assert.equal(mismatched.consumedMeters,175);assert.equal(m.netFabricMeters,180);assert.equal(m.balanceDifferenceMeters,2);assert.equal(m.consumptionDifferenceMeters,-5);assert.ok(m.flags.length>=2)
 assert.equal(validateStationRow({...b,returnedMeters:null},'1405/10/01',worker),null)
 assert.equal(validateStationRow({...b,returnedMeters:201},'1405/10/01',worker),null)
 const list=validateStationRow({...b,rollMeters:null,variableRollMeters:[99,101]},'1405/10/01',worker)
 assert.equal(list.consumedMeters,180)
 assert.equal(validateStationRow({...b,rollMeters:null,variableRollMeters:[100]},'1405/10/01',worker),null)
 assert.equal(validateStationRow({...b,station:'13'},'1405/10/01',worker),null)
 const z=validateStationRow({...b,outsideWasteMeters:0},'1405/10/01',worker)
 assert.equal(cutCheck(z).theoreticalGrossMeters,180)
 assert.equal(validateStationRow({...b,consumedMeters:0},'1405/10/01',worker).consumedMeters,0)
})

test('prior-roll excess is independent of returned material; v2 can retain incomplete production rows',()=>{
 const worker={allowed:['1'],approve:false}
 const b={...row,recordType:'handoff',reportReference:'prior-roll-synthetic',unit:'قطعه',deliveredCount:702,approvedCount:null,cutBalanceVersion:2,cutLengths:2,cutLengthMeters:95,rollCount:2,rollMeters:100,variableRollMeters:[],returnedMeters:20,extraInputMeters:15,outsideWasteMeters:5,wasteMeters:6,consumedMeters:null}
 const cut=validateStationRow(b,'1405/10/01',worker),check=cutCheck(cut)
 assert.equal(cut.deliveredCount,702);assert.equal(cut.consumedMeters,195);assert.equal(cut.extraInputMeters,15);assert.equal(check.rollTotal,200);assert.equal(check.loadedWithExtraMeters,215);assert.equal(check.netFabricMeters,195);assert.equal(check.theoreticalGrossMeters,195);assert.equal(check.flags.length,0)
 const incomplete=validateStationRow({...b,extraInputMeters:null},'1405/10/01',worker)
 assert.equal(incomplete.deliveredCount,702);assert.equal(incomplete.consumedMeters,null);assert.equal(incomplete.consumptionSource,'pending');assert.equal(cutCheck(incomplete).fabricBalanceStatus,'pending');assert.equal(cutCheck(incomplete).netFabricMeters,null)
 const manual=validateStationRow({...b,extraInputMeters:null,consumedMeters:197},'1405/10/01',worker)
 assert.equal(manual.consumedMeters,197);assert.equal(manual.consumptionSource,'reported');assert.equal(cutCheck(manual).netFabricMeters,null)
 const unknown=validateStationRow({...b,cutLengths:null,cutLengthMeters:null,rollCount:null,rollMeters:null,returnedMeters:null,extraInputMeters:null,wasteMeters:null,outsideWasteMeters:null},'1405/10/01',worker)
 assert.equal(unknown.deliveredCount,702);assert.equal(unknown.consumedMeters,null);assert.equal(cutCheck(unknown).rollTotal,null)
 const zero=validateStationRow({...b,extraInputMeters:0},'1405/10/01',worker)
 assert.equal(cutCheck(zero).netFabricMeters,180)
 const legacy=validateStationRow({...b,cutBalanceVersion:1,extraInputMeters:undefined},'1405/10/01',worker)
 assert.equal(legacy.consumedMeters,180);assert.equal(cutCheck(legacy).netFabricMeters,180)
 assert.equal(validateStationRow({...b,extraInputMeters:-1},'1405/10/01',worker),null)
 assert.equal(validateStationRow({...b,station:'13'},'1405/10/01',worker),null)
})

test('each roll has independent theoretical floor and actual scraps are not inferred',()=>{
 const access={allowed:['1'],approve:false}
 const b={...row,recordType:'handoff',reportReference:'roll-independent-example',unit:'قطعه',deliveredCount:17,approvedCount:null,cutBalanceVersion:2,cutLengths:null,cutLengthMeters:null,rollCount:2,rollMeters:5.9,variableRollMeters:[],returnedMeters:0,extraInputMeters:0,outsideWasteMeters:null,wasteMeters:1.5,consumedMeters:11.8,rollPieceStandardMeters:3,rollScrapMeters:[0.5,1]}
 const r=validateStationRow(b,'1405/10/01',access),detail=cutCheck(r).rollYield
 assert.equal(r.deliveredCount,17);assert.equal(r.consumedMeters,11.8);assert.equal(r.wasteMeters,1.5)
 assert.deepEqual(detail.rows.map(x=>x.theoreticalPieces),[1,1]);assert.equal(detail.theoreticalPieces,2);assert.equal(detail.theoreticalResidueMeters,5.8);assert.equal(detail.actualScrapMeters,1.5)
 const partial=cutCheck(validateStationRow({...b,rollScrapMeters:[0.5,null]},'1405/10/01',access)).rollYield
 assert.equal(partial.actualScrapMeters,null);assert.equal(partial.rows[1].actualScrapMeters,null)
 const unknown=cutCheck(validateStationRow({...b,rollPieceStandardMeters:null,rollScrapMeters:[0,1]},'1405/10/01',access)).rollYield
 assert.equal(unknown.theoreticalPieces,null);assert.equal(unknown.actualScrapMeters,1)
 const list=cutCheck(validateStationRow({...b,rollMeters:null,variableRollMeters:[5.9,6.2]},'1405/10/01',access)).rollYield
 assert.deepEqual(list.rows.map(x=>x.theoreticalPieces),[1,2]);assert.equal(list.theoreticalPieces,3);assert.equal(list.theoreticalResidueMeters,3.1)
 const incomplete=cutCheck(validateStationRow({...b,rollCount:3,rollMeters:null,variableRollMeters:[5.9,6.2]},'1405/10/01',access)).rollYield
 assert.equal(incomplete.theoreticalPieces,null);assert.equal(incomplete.actualScrapMeters,null)
 assert.equal(validateStationRow({...b,rollPieceStandardMeters:0},'1405/10/01',access),null)
 assert.equal(validateStationRow({...b,rollScrapMeters:[-1,0]},'1405/10/01',access),null)
 assert.ok(cutCheck(validateStationRow({...b,rollScrapMeters:[7,0]},'1405/10/01',access)).flags.some(x=>x.includes('دورریز واقعی')))
 assert.equal(validateStationRow({...b,station:'13'},'1405/10/01',access),null)
})

 test('direct quantity balance uses exact gross once; shortage is separate',()=>{
 const x={...row,recordType:'handoff',station:'11',unit:'عدد',deliveredCount:8151,consumedMeters:12147,rollPieceStandardMeters:1.49,wasteMeters:2}
 assert.equal(grossConsumption(12145,2,false),12147);assert.equal(grossConsumption(12147,2,true),12147);assert.equal(grossConsumption(12145,null,false),null)
 const q=quantityBalance(x);assert.ok(Math.abs(q.theoreticalCount-8152.34899328859)<1e-8);assert.equal(q.wasteEquivalentMeters,2.01);assert.ok(Math.abs(q.wasteEquivalent-2.01/1.49)<1e-10)
 assert.equal(quantityBalance({...x,consumedMeters:12144}).shortageMeters,.99);assert.equal(quantityBalance({...x,consumedMeters:12144}).wasteEquivalent,null)
 assert.equal(quantityBalance({...x,station:'13'}),null);assert.equal(quantityBalance({...x,recordType:'packing-approval'}),null);assert.equal(quantityBalance({...x,unit:'متر'}),null);assert.equal(quantityBalance({...x,rollPieceStandardMeters:null}),null)
 assert.equal(cutCheck(x).quantityBalance.wasteEquivalentMeters,2.01);assert.equal(x.wasteMeters,2);assert.equal(x.deliveredCount,8151)
})
