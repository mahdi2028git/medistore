import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from 'vue/compiler-sfc'
import {publicOperatorCatalog,parsePublicOperatorReport,publicConsumptionProposal} from '../shared/saba-public-operator-report.mjs'
import {issuePublicReportToken,verifyPublicReportToken,publicReportRate} from '../server/utils/saba-public-report-security.js'
import {readNativeReport,verifyNativeForApproval,nativeReportForReview,nativeReviewStatus} from '../shared/saba-operator-report-review.mjs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const g=(code,name,unit='عدد')=>({code,name,unit,group:Number(code.slice(0,3)),active:true})
const catalog=[g('2049999','برش فرضی'),g('2509999','برش کیف فرضی'),g('1019999','پارچه فرضی','متر'),g('4209999','کیف فرضی')]
const f=(productCode,id,station,workshop)=>({key:[productCode,id,id,'1'].join('|'),productCode,formulaId:id,formulaCode:id,version:'1',outputUnit:'عدد',outputQuantity:'10',scope:'cut-station',station,workshop,materials:[{code:'1019999',name:'پارچه فرضی',unit:'متر',quantity:'123.456',sourceRow:1}]})
const snap={schema:1,sourceFile:'private-test.xlsx',sourceSha256:'a'.repeat(64),sourceDate:'1405/10/02',catalog,variants:[f('2049999','private-id1','11','1'),f('2509999','private-id2','21','2')]},today='1405/10/06',id='11111111-1111-4111-8111-111111111111'
const build=shop=>{
 const c=publicOperatorCatalog(snap,shop),p=c.products.find(p=>p.code===(shop==='1'?'2049999':'2509999')),v=p.choices[0].variants[0]
 return {id,date:today,shop,power:0,rows:[{station:p.choices[0].station,stage:'',productCode:p.code,quantity:10,formulaKey:v.key,materials:[{code:'1019999',net:12,waste:null}],cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null,...(shop==='1'?{rollCount:null,rollLengthMeters:null}:{})}]}
}
test('public input catalog is scoped, strips source, formula IDs, output quantities, ingredient coefficients and stock',()=>{
 for(const shop of ['1','2']){
  const c=publicOperatorCatalog(snap,shop),json=JSON.stringify(c)
  assert.doesNotMatch(json,/private-test|private-id|123\.456|sourceSha256|outputQuantity|sourceRow|warehouseCode|stock/)
  assert.equal(c.products.some(p=>p.code==='2049999'),shop==='1')
  assert.equal(c.products.some(p=>p.code==='2509999'),shop==='2')
  assert.match(c.products.find(p=>p.code===(shop==='1'?'2049999':'2509999')).choices[0].variants[0].key,/^[a-f0-9]{24}$/)
 }
})
test('public submission reuses native parser and exact workday, model, stage, scope, optional rolls and zero waste',()=>{
 for(const shop of ['1','2']){
  const body=build(shop),ctx={snapshot:snap,shop,today,closed:[]},p=parsePublicOperatorReport(body,ctx)
  assert.ok(p);assert.equal(p.rows[0].materials[0].waste,0);assert.equal(p.rows[0].materials[0].expected,123.456)
  assert.equal(Object.hasOwn(p.rows[0],'rollCount'),shop==='1')
  assert.equal(parsePublicOperatorReport({...body,date:'1405/10/05'},ctx),null)
  assert.equal(parsePublicOperatorReport(body,{...ctx,closed:[today]}),null)
  assert.equal(parsePublicOperatorReport(body,{...ctx,shop:shop==='1'?'2':'1'}),null)
  assert.equal(parsePublicOperatorReport(body,{...ctx,snapshot:{...snap,sourceSha256:'b'.repeat(64)}}),null)
  assert.equal(parsePublicOperatorReport({...body,rows:[{...body.rows[0],approved:true}]},ctx),null)
  const {id,...report}=p,payload=JSON.stringify({...report,submittedBy:null,submittedVia:'public-form',submitterScope:'public-workshop-'+shop}),raw={request_id:id,status:'pending',payload}
  assert.ok(readNativeReport(raw,today));assert.equal(nativeReviewStatus(raw),'pending');assert.equal(nativeReportForReview(raw,today).unverifiedForm,true);assert.equal(verifyNativeForApproval(raw,snap,today),true)
  assert.equal(readNativeReport({...raw,payload:payload.replace('public-workshop-'+shop,'public-workshop-9')},today),null)
 }
})
test('submission nonce is signed, short-lived, and bound to shop and date; rate bucket is opaque',async()=>{
 const secret='a'.repeat(64),now=1800000000,token=issuePublicReportToken(secret,'1',today,now)
 assert.equal(verifyPublicReportToken(secret,token,'1',today,now+3),true)
 for(const [t,w,d,n] of [[token,'2',today,now+3],[token,'1','1405/10/07',now+3],[token,'1',today,now+7201],[token,'1',today,now],[token+'x','1',today,now+3]])assert.equal(verifyPublicReportToken(secret,t,w,d,n),false)
 const writes=[],db={prepare:sql=>({bind(...args){writes.push([sql,args]);return {first:async()=>({hits:1})}}})}
 assert.equal(await publicReportRate(db,secret,'submit-1','synthetic-ip',now,8),true)
 assert.match(writes[0][0],/hits<\? RETURNING hits/);assert.match(writes[0][1][0],/^[a-f0-9]{64}$/);assert.equal(writes[0][1][2],8)
})
test('public route compiles, displays two calendars and has explicit pending-only secure entry',()=>{
 const s=read('components/SabaPublicReportCalendars.vue'),{descriptor,errors}=parse(s)
 assert.deepEqual(errors,[]);const compiled=compileScript(descriptor,{id:'public-report'})
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'public-report.vue',id:'public-report',compilerOptions:{bindingMetadata:compiled.bindings}}).errors,[])
 assert.match(s,/v-for="w in calendar.workshops"/);assert.match(s,/!d.today\|\|!w.working/);assert.match(s,/ثبت تولید','مقادیر مصرفی','مرور و ارسال/)
 const ep=read('server/api/planning/saba-public-operator-report.js');assert.match(ep,/INSERT INTO saba_daily_inbox/);assert.match(ep,/'pending',\?/);assert.match(ep,/verifyPublicReportToken/);assert.match(ep,/prior.payload!==payload/);assert.match(ep,/getRequestHeader\(event,'origin'\)/);assert.doesNotMatch(ep,/UPDATE saba_daily_inbox|status='approved'|DELETE/)
 assert.match(read('pages/workshop-daily-report.vue'),/screen.value==='report'&&!privateHeaders\)\{window.location.replace\('\/production\/report-entry'/)
 assert.match(read('server/middleware/saba-survey.js'),/requireInternalProduction/)
})

test('selected consumption proposal calculates a mother pack and never records actual consumption',()=>{
 const items=[g('3049999','شان فرضی'),g('2139999','برش شان فرضی'),g('1059999','نایلون مادر فرضی')]
 const v={key:'3049999|fake|fake|1',productCode:'3049999',formulaId:'fake',formulaCode:'fake',version:'1',outputUnit:'عدد',outputQuantity:'80',scope:'whole-product',station:null,workshop:null,materials:[{code:'2139999',name:items[1].name,unit:'عدد',quantity:'80',sourceRow:2},{code:'1059999',name:items[2].name,unit:'عدد',quantity:'1',sourceRow:3}]}
 const snapshot={...snap,catalog:items,variants:[v]},shop='1'
 const choice=publicOperatorCatalog(snapshot,shop).products.find(p=>p.code==='3049999').choices.find(c=>c.station==='13')
 const row={station:'13',stage:'',productCode:'3049999',quantity:1520,formulaKey:choice.variants[0].key}
 const proposal=publicConsumptionProposal({shop,rows:[row]},{snapshot,shop})
 assert.deepEqual(proposal,{suggestions:[{index:0,materials:[{code:'2139999',quantity:1520},{code:'1059999',quantity:19}]}]})
 assert.equal(publicConsumptionProposal({shop,rows:[{...row,quantity:1521}]},{snapshot,shop}).suggestions[0].materials[1].quantity,20)
 assert.equal(publicConsumptionProposal({shop,rows:[row,row]},{snapshot,shop}),null)
 assert.equal(publicConsumptionProposal({shop,rows:[{...row,formulaKey:'fake'}]},{snapshot,shop}),null)
 assert.equal(publicConsumptionProposal({shop,rows:[{...row,quantity:0}]},{snapshot,shop}),null)
 assert.equal(publicConsumptionProposal({shop,rows:[row]},{snapshot,shop:'2'}),null)
 assert.doesNotMatch(JSON.stringify(proposal),/formulaKey|formulaId|sourceSha256|outputQuantity|sourceRow|fake/)
 const ep=read('server/api/planning/saba-public-operator-report.js')
 assert.match(ep,/if\(isProposal\)\{[\s\S]*return result[\s\S]*INSERT INTO saba_daily_inbox/)
 const component=read('components/SabaPublicReportCalendars.vue')
 assert.match(component,/استفاده از پیشنهاد/);assert.match(component,/@click="a.net=String\(a.suggested\)"/)
 assert.match(component,/materials:r.materials.map\(a=>\(\{code:a.code,net:num\(a.net\),waste:waste\(a.waste\)\}\)\)/)
})
