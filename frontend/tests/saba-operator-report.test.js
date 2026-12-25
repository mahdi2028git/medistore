import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,webcrypto} from 'node:crypto'
import {validateBomSnapshot,reportCatalog,parseOperatorReport,expectedQuantity,workingReportDay,capabilityWorkshop,selectedReportDay} from '../shared/saba-operator-report.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
// Invented unit-test data only. Real BOM and product names remain in private storage.
globalThis.crypto ||= webcrypto
const c=(code,name,unit='عدد')=>({code,name,unit,group:Number(code.slice(0,3)),active:true})
const catalog=[c('2049999','برش نمونه فرضی 38 گرم'),c('2049998','برش نمونه بدون فرمول'),c('1019999','پارچه فرضی','متر'),c('1039999','کش فرضی','سانتی متر'),c('3039999','کلاه فرضی'),c('4019999','ست فرضی'),c('2509999','برش کیف فرضی'),c('4209999','کیف فرضی'),c('4209998','کیف نمونه بدون فرمول'),c('1119999','زیپ فرضی','متر')]
const m=(code,quantity)=>({code,name:catalog.find(c=>c.code===code).name,unit:catalog.find(c=>c.code===code).unit,quantity,sourceRow:1})
const f=(productCode,id,batch,materials,station=null,workshop=null)=>({key:[productCode,id,id,'1'].join('|'),productCode,formulaId:id,formulaCode:id,version:'1',outputUnit:'عدد',outputQuantity:batch,scope:station?'cut-station':'whole-product',station,workshop,materials})
const cut=f('2049999','A','2',[m('1019999','1.5')],'11','1'),setA=f('4019999','B','100',[m('2049999','100'),m('1039999','5000')]),setB=f('4019999','C','100',[m('3039999','100'),m('1039999','2500')]),bag=f('4209999','D','1',[m('2509999','1'),m('1119999','1.1')])
const snapshot={schema:1,sourceFile:'synthetic-fixture.xlsx',sourceSha256:'a'.repeat(64),sourceDate:'1405/10/02',catalog,variants:[cut,setA,setB,bag]}
const ctx={today:'1405/10/05',allowed:['1','2'],snapshot,closed:[]},id='11111111-1111-4111-8111-111111111111'
const base=rows=>({id,date:ctx.today,shop:'1',power:0,rows})
const row=(f,station='11',quantity=2,state='')=>({station,stage:state,productCode:f.productCode,quantity,formulaKey:f.key,materials:f.materials.map(m=>({code:m.code,net:null,waste:null})),cutLengthMeters:station==='11'?10.54:null,cutLengths:station==='11'?3:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null})
const parse=(body,changes={})=>parseOperatorReport(body,{...ctx,...changes})
test('synthetic snapshot validates original batch ratio; invalid material fails',()=>{assert.equal(validateBomSnapshot(snapshot),snapshot);assert.equal(expectedQuantity(2,'2','1.5'),1.5);assert.equal(expectedQuantity(6,'100','5000'),300);assert.equal(expectedQuantity(1,'150','1'),.006667);const bad=structuredClone(snapshot);bad.variants[0].materials[0].code='9999999';assert.equal(validateBomSnapshot(bad),null)})
test('station scoped search finds exact product code only within permitted station catalog',()=>{const a=reportCatalog(snapshot,['1']),b=reportCatalog(snapshot,['2']);assert(a.products.some(x=>x.code==='2049999'));assert(!a.products.some(x=>x.code==='4209999'));assert(b.products.some(x=>x.code==='4209999'));assert.deepEqual(rankProducts(a.products,'2049999').map(x=>x.code),['2049999']);assert.equal(rankProducts(a.products,'4209999').length,0);assert(rankProducts(a.products,'برش نمونه فرضی 38 گرم').some(x=>x.code==='2049999'))})
test('required actual positive amount, explicit SKU, workshop, date, cut length/layers and working day',()=>{const r=row(cut);assert(workingReportDay(ctx.today));const b=base([r]);assert(parse(b));for(const bad of [{shop:'2'},{date:'1405/10/04'},{power:-1},{rows:[]},{rows:[{...r,quantity:0}]},{rows:[{...r,quantity:-1}]},{rows:[{...r,quantity:null}]},{rows:[{...r,productCode:'نام کالا'}]},{rows:[{...r,station:'21'}]},{rows:[r,r]},{rows:[{...r,approved:1}]}])assert.equal(parse({...b,...bad}),null);assert.equal(parse(b,{closed:[ctx.today]}),null);assert.equal(parse(b,{allowed:['2']}),null);assert.equal(parse({...b,date:'1405/10/16'},{today:'1405/10/16'}),null);assert.equal(parse(base([{...r,cutLengths:null}])),null);assert.equal(parse(base([{...r,cutLengthMeters:null}])),null)})
test('actual net nullable, blank waste zero for new reports, expected not actual or automatic stock, layer measurement',()=>{const r=row(cut);let p=parse(base([r]));assert.equal(p.rows[0].materials[0].expected,1.5);assert.equal(p.rows[0].materials[0].net,null);assert.equal(p.rows[0].materials[0].waste,0);assert.equal(parse(base([r]),{reviewStored:true}).rows[0].materials[0].waste,null);assert.equal(p.rows[0].consumedMeters,null);assert.equal(p.rows[0].layMeters,31.62);r.materials[0].net=1.2;r.materials[0].waste=0;p=parse(base([r]));assert.equal(p.rows[0].materials[0].gross,1.2);assert.equal(p.rows[0].materials[0].expected,1.5);assert.equal(p.rows[0].wasteMeters,0);r.materials[0].waste=null;assert.equal(parse(base([r])).rows[0].consumedMeters,1.2);assert.equal(parse(base([r]),{reviewStored:true}).rows[0].consumedMeters,null);r.materials[0].net=-1;assert.equal(parse(base([r])),null)})
test('multiple formulas require explicit variant and exact materials; set output maps one source unit to complete set',()=>{const r=row(setA,'13',6),p=parse(base([r]));assert.equal(p.rows[0].unit,'ست');assert.equal(p.rows[0].formula.scope,'whole-product');assert.equal(p.rows[0].materials.find(m=>m.code==='1039999').expected,300);assert.equal(p.rows[0].materials.find(m=>m.code==='2049999').kind,'component');assert.equal(parse(base([{...r,formulaKey:''}])),null);assert.equal(parse(base([{...r,formulaKey:setB.key}])),null);assert(parse(base([row(setB,'13',6)])))} )
test('second workshop references verified components and different material units; actual count cannot be decimal',()=>{const r=row(bag,'22',4),p=parse({...base([r]),shop:'2'});assert(p);assert.equal(p.rows[0].formula.scope,'whole-product');assert.equal(p.rows[0].materials.find(x=>x.code==='2509999').expected,4);assert.equal(p.rows[0].materials.find(x=>x.code==='1119999').expected,4.4);assert.equal(p.rows[0].materials.find(x=>x.code==='2509999').kind,'component');assert.equal(p.rows[0].materials.find(x=>x.code==='1119999').kind,'material');assert(p.rows[0].materials.every(x=>x.net===null));r.materials.find(x=>x.code==='2509999').net=1.5;assert.equal(parse({...base([r]),shop:'2'}),null);assert(!('stockMovementDraft' in p.rows[0]))})
test('unknown formula does not invent material or coefficient; actual count can still be reported',()=>{const r={station:'22',stage:'',productCode:'4209998',quantity:1,formulaKey:'',materials:[],cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null};const x=parse({...base([r]),shop:'2'});assert(x);assert.equal(x.rows[0].formula,null);assert.deepEqual(x.rows[0].materials,[]);assert.equal(parse({...base([{...r,materials:[{code:'1019999',net:3,waste:0}]}]),shop:'2'}),null)})
test('cut without known formula keeps net actual, blank waste zero only in new reports',()=>{const r={station:'11',stage:'',productCode:'2049998',quantity:1,formulaKey:'',materials:[],cutLengthMeters:10.54,cutLengths:1,cutUnknownNetMeters:8,cutUnknownWasteMeters:null};const x=parse(base([r]));assert(x);assert.equal(x.rows[0].netFabricMeters,8);assert.equal(x.rows[0].wasteMeters,0);assert.equal(x.rows[0].materialCode,null);assert.equal(x.rows[0].consumedMeters,8);assert.equal(parse(base([r]),{reviewStored:true}).rows[0].wasteMeters,null);r.cutUnknownWasteMeters=0;assert.equal(parse(base([r])).rows[0].consumedMeters,8)})
test('capability exact random-shape header hash, cross-workshop rejected and disabled absent secret',async()=>{const token='a'.repeat(43),hash=createHash('sha256').update(token).digest('hex');assert.equal(await capabilityWorkshop('1',token,{SABA_REPORT_KEY_1_HASH:hash}),'1');assert.equal(await capabilityWorkshop('2',token,{SABA_REPORT_KEY_1_HASH:hash}),null);assert.equal(await capabilityWorkshop('1','b'.repeat(43),{SABA_REPORT_KEY_1_HASH:hash}),null);assert.equal(await capabilityWorkshop('1',token,{}),null)})
test('new route only writes protected pending inbox, one private snapshot read, exact receipt and fragment auth',()=>{const api=readFileSync(new URL('../server/api/planning/saba-operator-report.js',import.meta.url),'utf8'),page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8'),store=readFileSync(new URL('../server/utils/saba-operator-bom.js',import.meta.url),'utf8');assert.match(api,/SELECT \?,\?,'pending',\?/);assert.doesNotMatch(api,/INSERT INTO (goods_master|saba_cutting_daily|orders)/);assert.match(api,/ON CONFLICT\(request_id\) DO NOTHING/);assert.match(api,/prior.payload!==payload/);assert.match(api,/capabilityWorkshop\(headerShop,token,env\)/);assert.match(store,/SELECT payload FROM saba_operator_bom_snapshot WHERE id=1/);assert.doesNotMatch(store,/CREATE TABLE|SELECT \* FROM goods_master/);assert.match(page,/result.receipt!==pending.value.id/);assert.match(page,/location.hash.slice\(1\)/);assert.match(page,/history.replaceState/);assert.match(page,/فهرست کالا و فرم موقتاً قابل دریافت نیست/);assert.match(page,/تعداد طاقه \(اختیاری\)/);assert.doesNotMatch(page,/SABA_REPORT_KEY_[12]_HASH/);assert.doesNotMatch(page,/sourceSha256/)} )

test('selected working date remains exact; future or past cannot become today actual',()=>{assert.deepEqual(selectedReportDay('1405/10/05',ctx.today),{date:ctx.today,today:ctx.today,mode:'today'});assert.equal(selectedReportDay('1405/10/06',ctx.today).mode,'future');assert.equal(selectedReportDay('1405/10/01',ctx.today).mode,'past');assert.equal(selectedReportDay('1405/13/01',ctx.today),null);assert.equal(selectedReportDay(['1405/10/05'],ctx.today),null);assert.equal(parse({...base([row(cut)]),date:'1405/10/06'}),null);assert.equal(parse({...base([row(cut)]),date:'1405/10/01'}),null)});

test('calendar context starts at station/product and never asks for date/workshop twice',()=>{const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8'),api=readFileSync(new URL('../server/api/planning/saba-operator-report.js',import.meta.url),'utf8');assert.match(page,/step.value=1/);assert.match(page,/v-if="!fixedContext"/);assert.match(page,/stepTotal=3/);assert.match(page,/validateOutput\(\)\|\|\(step.value===2\?validateMaterials\(\)/);assert.match(page,/query.date=route.query.date/);assert.match(page,/query.workshop=route.query.workshop/);assert.match(page,/config.readOnly/);assert.match(page,/کارگاه \{\{fa\(headerShop\)\}\} ·/);assert.match(page,/stepNumber/);assert.doesNotMatch(page,/label>تاریخ گزارش/);assert.match(page,/ثبت گزارش تولید/);assert.match(api,/selected.mode!=='today'\|\|!active.length/);assert.match(api,/!access.allowed.includes\(q.workshop\)/);assert.match(api,/parseOperatorReport\(body,\{today,/);assert.match(api,/readOnly:true/)});

test('semantic workshop selection is scoped to the exact authorized station, no raw private names',async()=>{
 const {workshopSearchScope}=await import('../server/utils/workshop-semantic-search.mjs')
 const s=structuredClone(snapshot);s.catalog[0].name='برش گان بیمار';s.catalog[1].name='برش گان بیمار ساده'
 const body={shop:'1',station:'11',stage:'',query:'برش گان'}
 const scoped=workshopSearchScope(s,['1'],body)
 assert(scoped);assert.equal(scoped.namespace,'workshop-1|11|cut');assert.equal(scoped.scope.mode,'rerank');assert.deepEqual(scoped.scope.candidates.map(p=>p.code).sort(),['2049998','2049999'])
 for(const bad of [{shop:'2'},{station:'21'},{stage:'pack'},{query:'گان 38 گرم'},{query:'گان اسلیو'},{query:'گان مشتری خصوصی'},{extra:'private payload'}])assert.equal(workshopSearchScope(s,['1'],{...body,...bad}),null)
 assert.equal(workshopSearchScope(s,['2'],body),null)
 const privateCatalog=structuredClone(s);privateCatalog.catalog.push(c('2049997','برش گان بیمارستان عرفان'))
 assert.equal(workshopSearchScope(privateCatalog,['1'],body),null,'Private matching SKU name must not be sent or silently dropped')
 const possible=workshopSearchScope(privateCatalog,['1'],{...body,query:'گان بیمارستانی'})
 if(possible)assert(possible.scope.candidates.every(p=>!p.name.includes('عرفان')&&p.code!=='2049997'))
 const api=readFileSync(new URL('../server/api/planning/saba-operator-report.js',import.meta.url),'utf8')
 assert(api.indexOf('capabilityWorkshop(headerShop,token,env)')<api.indexOf('if(semantic)return boundedWorkshopSearch'))
 assert(api.indexOf('stationAccess(actor,role,affiliation)')<api.indexOf('if(semantic)return boundedWorkshopSearch'))
 assert(api.indexOf('!shop||!shop.working')<api.indexOf('if(semantic)return boundedWorkshopSearch'))
 assert(api.indexOf('if(semantic)return boundedWorkshopSearch')<api.indexOf('parseOperatorReport(body'))
})

test('extra declared consumables use exact active raw catalogue and unit, no duplicated formula ingredient',()=>{
 const raw=structuredClone(snapshot);raw.catalog.push(c('1059999','بسته فرضی','عدد'))
 const goods=reportCatalog(raw,['1']).consumables
 assert(goods.some(g=>g.code==='1059999'&&g.unit==='عدد'));assert(!goods.some(g=>g.code==='2049999'));assert.equal(reportCatalog(raw,[]).consumables.length,0)
 const r={...row(cut),consumables:[{code:'1119999',net:2.5,waste:0.1},{code:'1059999',net:2,waste:0}]}
 const x=parse(base([r]),{snapshot:raw});assert(x);assert.deepEqual(x.rows[0].consumables.map(a=>[a.code,a.unit,a.net,a.waste,a.gross]),[['1119999','متر',2.5,0.1,2.6],['1059999','عدد',2,0,2]])
 assert.equal(x.rows[0].materials[0].expected,1.5);assert(!('stockMovementDraft' in x.rows[0]))
 for(const extras of [[{code:'1019999',net:1,waste:0}],[{code:'2049999',net:1,waste:0}],[{code:'1059999',net:1.5,waste:0}],[{code:'1059999',net:null,waste:1}],[{code:'1059999',net:0,waste:0}],[{code:'1119999',net:2,waste:0},{code:'1119999',net:1,waste:0}],null])assert.equal(parse(base([{...r,consumables:extras}]),{snapshot:raw}),null)
 const unknown={station:'22',stage:'',productCode:'4209998',quantity:1,formulaKey:'',materials:[],consumables:[{code:'1119999',net:1.1,waste:null}],cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null}
 assert.equal(parse({...base([unknown]),shop:'2'},{snapshot:raw}).rows[0].consumables[0].gross,1.1);assert.equal(parse({...base([unknown]),shop:'2'},{snapshot:raw,reviewStored:true}).rows[0].consumables[0].gross,null)
 const old=parse(base([row(cut)]));assert.equal(Object.hasOwn(old.rows[0],'consumables'),false)
})

test('three-step daily report preserves old and new drafts while validating production and then consumption',async()=>{
 const {restoredReportStep}=await import('../shared/saba-operator-steps.mjs')
 assert.equal(restoredReportStep({v:1,step:2}),1);assert.equal(restoredReportStep({v:1,step:3}),3);assert.equal(restoredReportStep({v:2,step:2}),2);assert.equal(restoredReportStep({v:2,step:3},'bad product'),1);assert.equal(restoredReportStep({v:2,step:3},'','bad material'),2)
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8'),production=page.slice(page.indexOf('<template v-if="step===1"'),page.indexOf('<template v-if="step===2"')),consumption=page.slice(page.indexOf('<template v-if="step===2"'),page.indexOf('<section v-if="step===3"'))
 assert.match(production,/افزودن محصول/);assert.doesNotMatch(production,/افزودن قلم مصرفی|v-model="materialActual/)
 assert.match(consumption,/افزودن قلم مصرفی/);assert.match(consumption,/مصرف استاندارد/);assert.match(consumption,/v-model="materialActual/);assert.match(consumption,/r.rollLengthMeters/);assert.match(consumption,/r.rollCount/);assert.doesNotMatch(consumption,/v-model="r.cutLengthMeters"|v-model="r.cutLengths"/)
 assert.match(page,/step===3\?submit\(\):next\(\)/);assert.match(page,/const value=\{v:2/);assert.match(page,/restoredReportStep\(d,validateOutput\(\),validateRows\(\)\)/)
 assert.match(page,/pending.value=d.pending;step.value=3;await recoverReceipt\(\)/)
})

test('cut report records roll length/count, not editable cutting table dimensions or guessed consumption',()=>{
 const legacy=row(cut,'11',2),input={...legacy,cutLengthMeters:null,cutLengths:null,rollLengthMeters:10.54,rollCount:3},p=parse(base([input]))
 assert(p);assert.equal(p.rows[0].rollCount,3);assert.equal(p.rows[0].rollLengthMeters,10.54);assert.equal(p.rows[0].rollTotalMeters,31.62);assert.equal(p.rows[0].layMeters,null);assert.equal(p.rows[0].netFabricMeters,null)
 assert.equal(parse(base([{...input,rollCount:0}])),null);assert.equal(parse(base([{...input,rollLengthMeters:0}])),null);assert.equal(parse(base([{...input,cutLengthMeters:10}])),null)
 const mixed=parse(base([{...input,rollLengthMeters:null}]));assert(mixed);assert.equal(mixed.rows[0].rollTotalMeters,null);const countUnknown=parse(base([{...input,rollCount:null}]));assert(countUnknown);assert.equal(countUnknown.rows[0].rollTotalMeters,null);assert(parse(base([{...input,rollCount:null,rollLengthMeters:null}])))
 assert(parse(base([legacy])));assert.equal(parse(base([{...row(setA,'13',2),rollLengthMeters:10,rollCount:1}])),null)
})

test('native report uses one explicit searchable choice for product and additional material, keyboard accessible',()=>{
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8'),combo=readFileSync(new URL('../components/SabaSearchCombobox.vue',import.meta.url),'utf8')
 assert.match(page,/<SabaSearchCombobox :id="'product-'\+r.key"/);assert.match(page,/<SabaSearchCombobox :id="'consumable-'\+a.key"/)
 assert.doesNotMatch(page,/<select v-model="r.productCode"|<select v-model="a.code"/)
 assert.match(page,/function clearProduct\(r\)\{r.productCode=''/);assert.match(page,/if\(r.productCode\)r.query=''/)
 assert.match(combo,/role="combobox"/);assert.match(combo,/role="listbox"/);assert.match(combo,/aria-activedescendant/);assert.match(combo,/ArrowDown/);assert.match(combo,/if\(active.value>=0\)\{event.preventDefault\(\);pick/);assert.match(combo,/emit\('select',item\)/)
})

test('roll dimensions apply only to workshop 1 cutting; workshop 2 can report without rolls or table dimensions',()=>{
 const cut2={station:'21',stage:'',productCode:'2509999',quantity:1,formulaKey:'',materials:[],cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:2,cutUnknownWasteMeters:.1},b={...base([cut2]),shop:'2'}
 const x=parse(b);assert(x);assert.equal(x.rows[0].netFabricMeters,2);assert.equal(x.rows[0].layMeters,null);assert(!Object.hasOwn(x.rows[0],'rollCount'))
 const forged={...b,rows:[{...cut2,rollCount:3,rollLengthMeters:10.54}]}
 assert.equal(parse(forged),null);assert.equal(parse({...b,rows:[{...cut2,rollCount:null,rollLengthMeters:null}]}),null)
 const historic=parse(forged,{reviewStored:true});assert(historic);assert.equal(historic.rows[0].rollTotalMeters,31.62)
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8')
 assert.match(page,/const showRoll=r=>shop.value==='1'&&mode\(r\)==='cut'/);assert.match(page,/<template v-if="showRoll\(r\)"><label>قد طاقه/);assert.match(page,/\.\.\.\(showRoll\(r\)\?\{rollCount:num/);assert.match(page,/serializeRows\(w\)/)
})

test('blank waste defaults only new native report material inputs, preserving invalid rejection and explicit values',()=>{
 const r=row(cut);r.materials[0].net=5;r.materials[0].waste=2
 assert.equal(parse(base([r])).rows[0].consumedMeters,7)
 for(const bad of [-1,'bad',NaN]){r.materials[0].waste=bad;assert.equal(parse(base([r])),null)}
 const page=readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8');assert.match(page,/خالی = صفر/);assert.match(page,/waste:wasteValue\(a.waste\)/)
})
