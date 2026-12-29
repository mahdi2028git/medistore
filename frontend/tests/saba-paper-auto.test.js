
import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzePaperIntake,nativePaperCandidate,structuredPaperText,visiblePaperTable,nativeConflict,validPaperMeta} from '../shared/saba-paper-auto.mjs'
import {readNativeReport,verifyNativeForApproval} from '../shared/saba-operator-report-review.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const today='1405/10/08',g={code:'2040027',name:'برش گان بیمار MRI آبی نفتی 25 گرم',group:204,active:true,unit:'عدد'},m={code:'1010061',name:'اسپان آبی نفتی 25 گرم عرض 100',group:101,active:true,unit:'متر'}
const formula={key:g.code+'|507|11013|1',productCode:g.code,formulaId:'507',formulaCode:'11013',version:'1',outputUnit:'عدد',outputQuantity:'1',lastEdited:'1405/10/08',scope:'cut-station',workshop:'1',station:'11',materials:[{code:m.code,name:m.name,unit:'متر',quantity:'1.6',sourceRow:1}]}
const snapshot={schema:1,sourceFile:'formula.xlsx',sourceSha256:'a'.repeat(64),sourceDate:today,catalog:[g,m],variants:[formula],excluded:[]}
const row=(q,net,waste)=>({nameRaw:g.name,codeRaw:g.code,quantityRaw:String(q),unitRaw:'عدد',code:g.code,quantity:q,unit:'عدد',materials:[{nameRaw:m.name,codeRaw:m.code,netRaw:String(net),wasteRaw:String(waste),unitRaw:'متر',code:m.code,net,waste,unit:'متر'}]})
const page=(rows,date=today)=>({page:1,dateRaw:date,date,shop:'1',stage:'cut',rawText:'متن اصلی آزمایشی؛ بدون ثبت واقعی',rows,uncertainty:[]})
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
test('two actual paper lots preserve source amounts, separately compute supplier shortfalls and waste',()=>{
 const p=page([row(3657,5851.1,1),row(3728,5964.8,1)],'1405/10/07'),meta={power:0,station:'11',lots:[{row:0,laidLengthMeters:9.6,laidCount:609.5,rollCount:3,rollLengthMeters:2000,closedWithoutRemainder:true},{row:1,laidLengthMeters:9.6,laidCount:621+1/3,rollCount:3,rollLengthMeters:2000,closedWithoutRemainder:true}]}
 const a=analyzePaperIntake(p,snapshot,meta,today)
 assert.equal(a.calculations.rows[0].laidMeters,5851.2)
 assert.equal(a.calculations.rows[0].materials[0].net,5851.1)
 assert.equal(a.calculations.rows[0].rollVariance.shortfallMeters,147.9)
 assert.equal(a.calculations.rows[1].laidMeters,5964.8)
 assert.equal(a.calculations.rows[1].rollVariance.shortfallMeters,34.2)
 assert.deepEqual(a.calculations.rollVariance,{nominalMeters:12000,grossMeters:11817.9,unaccountedMeters:182.1,shortfallMeters:182.1})
 assert.equal(a.calculations.totals[0].quantity,7385)
 assert.equal(a.calculations.totals[0].net,11815.9)
 assert.equal(a.calculations.totals[0].waste,2)
 assert.equal(a.calculations.totals[0].gross,11817.9)
 assert.equal(a.calculations.totals[0].orderEquivalent,7386.1875)
 assert.equal(a.calculations.totals[0].wasteEquivalent,1.25)
 assert.ok(a.reasons.some(r=>r.includes('اختلاف طول قد')))
 assert.ok(a.reasons.some(r=>r.includes('چند سری')))
 assert.equal(nativePaperCandidate(a,meta,snapshot,today,[],id),null)
 const confirmed=nativePaperCandidate(a,meta,snapshot,today,[],id,{confirmed:true});assert.ok(confirmed);assert.equal(confirmed.date,'1405/10/07');assert.equal(confirmed.rows[0].good,7385);assert.equal(confirmed.rows[0].materials[0].gross,11817.9);assert.equal(confirmed.rows[0].rollCount,6)
})
test('nominal roll difference stays unconfirmed if rolls are open, actual waste not inferred',()=>{
 const p=page([row(3657,5851.1,1)]),base={row:0,laidLengthMeters:9.6,laidCount:609.5,rollCount:3,rollLengthMeters:2000}
 let a=analyzePaperIntake(p,snapshot,{power:0,station:'11',lots:[{...base,supplierShortfallMeters:149}]},today)
 assert.equal(a.calculations.rows[0].rollVariance.unaccountedMeters,147.9)
 assert.equal(a.calculations.rows[0].rollVariance.shortfallMeters,null)
 assert.equal(a.calculations.totals[0].waste,1)
 a=analyzePaperIntake(p,snapshot,{power:0,station:'11',lots:[{...base,reusableRemainderMeters:147.9}]},today)
 assert.equal(a.calculations.rows[0].rollVariance.varianceMeters,0);assert.equal(a.calculations.rollVariance.shortfallMeters,null)
 const missing=row(100,160,1);missing.materials[0].waste=null
 a=analyzePaperIntake(page([missing]),snapshot,{power:0,station:'11',lots:[base]},today)
 assert.equal(a.calculations.rows[0].rollVariance.grossMeters,null);assert.equal(a.calculations.rollVariance,null)
 assert.equal(validPaperMeta({lots:[{...base,closedWithoutRemainder:'true'}]}),false)
 assert.equal(validPaperMeta({lots:[{...base,closedWithoutRemainder:true,reusableRemainderMeters:10}]}),false)
})
test('unambiguous exact structured report produces native pending candidate, missing actuals or conflicting name do not',()=>{
 const p=page([row(100,160,1)]),meta={power:0,station:'11',rollCount:1,rollLengthMeters:2000}
 const a=analyzePaperIntake(p,snapshot,meta,today)
 assert.deepEqual(a.reasons,[])
 const native=nativePaperCandidate(a,meta,snapshot,today,[],id)
 assert.ok(native)
 assert.equal(native.rows[0].good,100)
 assert.equal(native.rows[0].materials[0].gross,161)
 const {id:ignore,...report}=native,payload=JSON.stringify({...report,submittedBy:null,submittedVia:'manager-paper',submitterScope:'manager-paper-admin'})
 const raw={request_id:id,payload,status:'pending'}
 assert.ok(readNativeReport(raw,today))
 assert.ok(verifyNativeForApproval(raw,snapshot,today))
 assert.ok(analyzePaperIntake(page([{...row(100,160,1),nameRaw:'برش گان 38 گرم'}]),snapshot,meta,today).reasons.length)
 const bad=row(100,160,1);bad.materials[0].waste=null
 assert.ok(analyzePaperIntake(page([bad]),snapshot,meta,today).reasons.length)
 assert.ok(analyzePaperIntake(p,snapshot,{},today).reasons.length)
 const noUnit={...row(100,160,1),unit:null,unitRaw:null};const suggestion=analyzePaperIntake(page([noUnit]),snapshot,meta,today);assert.equal(suggestion.calculations.rows[0].suggestedUnit,'عدد');assert.equal(suggestion.page.rows[0].unit,null);assert.equal(nativePaperCandidate(suggestion,meta,snapshot,today,[],id),null)
})
test('structured CSV exact actuals and JSON metadata, rough paper text cannot invent values',()=>{
 const header='date,shop,stage,station,power,product_code,product_name,quantity,unit,material_code,material_name,material_unit,net,waste'
 const source=header+'\n'+[today,'1','cut','11','0',g.code,g.name,'100','عدد',m.code,m.name,'متر','160','1'].join(',')
 const [parsed]=structuredPaperText(source,today)
 assert.equal(parsed.page.rows[0].materials[0].waste,1);assert.equal(parsed.meta.power,0)
 assert.ok(nativePaperCandidate(analyzePaperIntake(parsed.page,snapshot,parsed.meta,today),parsed.meta,snapshot,today,[],id))
 const [j]=structuredPaperText(JSON.stringify({pages:[{...page([row(100,160,0)]),meta:{power:0,station:'11'}}]}),today)
 assert.equal(j.meta.station,'11')
 const tab=visiblePaperTable([['فرم تولید برش کاری','تاریخ: ۱۴۰۵/۱۰/۰۸','کارگاه ۱'],['نام محصول نیمه‌ساخته','مقدار','نوع محصول مصرفی','مقدار محصول مصرفی','ضایعات'],[g.name,'3654+3=3657',m.name,'۵۸۵۱/۱ متر','۱۴۹ و ۱ متر']],today)
 assert.equal(tab.stage,'cut');assert.equal(tab.rows[0].quantity,3657);assert.equal(tab.rows[0].materials[0].net,5851.1);assert.equal(tab.rows[0].materials[0].waste,null)
})
test('manager-only OCR and intake, atomic stock guard, no raw image storage or production approval',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 const api=read('server/api/planning/saba-paper-auto-intake.js'),ocr=read('server/api/planning/saba-paper-ocr.post.js')
 assert.match(api,/requireSabaPlanningManager\(event,method==='POST'\)/)
 assert.match(api,/await digest\(sourceBytes\)===sha/)
 assert.match(api,/prepareFinalCutGuard/);assert.match(api,/db.batch\(batch\)/);assert.match(api,/saba_paper_auto_review_attempt_v1/);assert.match(api,/status='pending' AND analysis=\?/)
 assert.match(api,/status='native-pending'/);assert.doesNotMatch(api,/status='approved'|UPDATE saba_sepidar_kardex/)
 assert.match(ocr,/requireSabaPlanningManager\(event,true\)/)
 assert.match(ocr,/@cf\/cloudflare\/clairic/);assert.match(ocr,/reviewRequired:true/)
 assert.doesNotMatch(ocr,/INSERT INTO .*image|fetch\(/)
})

test('database predicate prevents another report for the same day, workshop and exact code without counting across shops or dates',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE saba_daily_inbox(request_id TEXT PRIMARY KEY,status TEXT,payload TEXT)')
 const sql="INSERT INTO saba_daily_inbox(request_id,status,payload) SELECT ?,'pending',? WHERE 1=1"+nativeConflict
 function add(id,date,shop,code){return db.prepare(sql).run(id,JSON.stringify({date,shop:Number(shop),rows:[{productCode:code}]}),shop,date,JSON.stringify([code])).changes}
 assert.equal(add('a',today,'1','2040027'),1)
 assert.equal(add('b',today,'1','2040027'),0)
 assert.equal(add('c',today,'1','2040026'),1)
 assert.equal(add('d',today,'2','2040027'),1)
 assert.equal(add('e','1405/10/07','1','2040027'),1)
 db.close()
})

