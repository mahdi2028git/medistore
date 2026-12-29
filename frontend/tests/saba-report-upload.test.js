import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reportSheetRows,reportPdfPositionedRows,parseReportComparison,compareProductionReport,sourceStage,websiteStage} from '../shared/saba-report-upload.mjs'
const today='1405/10/08',catalog=[{code:'2040027',name:'برش گان بیمار (MRI) آبی نفتی 25 گرم',unit:'عدد'},{code:'2040026',name:'برش گان بیمار تک صورتی 38 گرم',unit:'عدد'},{code:'2130018',name:'برش شان 150*150 آبی روشن تک لایه 50 گرم',unit:'عدد'}]
const row={name:catalog[0].name,code:null,quantity:2475,unit:'عدد'}
const report=(rows=[row])=>parseReportComparison({date:'1405/10/06',shop:'1',stage:'cut',rows},today)
const receipt={id:'receipt:1',number:'1',code:'2040027',stage:'cut',unit:'عدد',quantity:2475}
const order={...receipt,id:'order:1',quantity:2500}
const src=(receipts=[],orders=[],website=[])=>({receipts,orders,website})
test('explicit Persian workbook headers, numbers and date; unknown prices/quantity and mixed scope rejected',()=>{
 const rows=[['عنوان کالا','مقدار واقعی تولید','واحد','تاریخ','کارگاه','مرحله'],[catalog[0].name,'۲۴۷۵','عدد','۱۴۰۵/۱۰/۰۶','۱','برش']]
 assert.deepEqual(reportSheetRows(rows),{date:'1405/10/06',shop:'1',stage:'cut',rows:[{name:row.name,code:'',quantity:2475,unit:'عدد'}]})
 assert.equal(reportSheetRows([...rows,[row.name,'2475','عدد','1405/10/05','1','برش']]),null)
 assert.equal(reportSheetRows([['نام کالا','قیمت','واحد'],[row.name,'2475','عدد']]),null)
 assert.equal(reportSheetRows([rows[0],[row.name,'2475 ریال','عدد','1405/10/06','1','برش']]),null)
})
test('scope, quantity, stage, unit and date validation',()=>{
 assert.ok(report())
 for(const overrides of [{date:'1405/10/09'},{stage:'finished'},{shop:'3'},{rows:[{...row,quantity:'2475+1'}]},{rows:[{...row,quantity:1.5}]},{rows:[{...row,unit:'ناشناخته'}]}])assert.equal(parseReportComparison({date:'1405/10/06',shop:'1',stage:'cut',rows:[row],...overrides},today),null)
})
test('exact receipt separately from order and site, stage/unit mismatch never exact',()=>{
 let r=compareProductionReport(report(),catalog,src([receipt],[order],[]))[0]
 assert.equal(r.match.mode,'exact-name');assert.equal(r.receipt.status,'exact');assert.equal(r.order.status,'different');assert.equal(r.website.status,'not-found')
 r=compareProductionReport(report(),catalog,src([], [{...order,quantity:2475}],[]))[0]
 assert.equal(r.receipt.status,'not-found');assert.equal(r.order.status,'order-only')
 assert.equal(compareProductionReport(report(),catalog,src([{...receipt,stage:'pack'}]))[0].receipt.status,'different')
 assert.equal(compareProductionReport(report(),catalog,src([{...receipt,unit:'ست'}]))[0].receipt.status,'different')
})
test('known code conflict, approximate names and duplicate candidates never certify receipt',()=>{
 assert.equal(compareProductionReport(report([{...row,code:'2040026'}]),catalog,src([receipt]))[0].match.mode,'code-conflict')
 assert.equal(compareProductionReport(report([{...row,name:'برش گان بیمار MRI نفتی',code:''}]),catalog,src([receipt]))[0].receipt.status,'unresolved')
 assert.equal(compareProductionReport(report(),catalog,src([receipt,{...receipt,id:'receipt:2'}]))[0].receipt.status,'ambiguous')
 assert.equal(compareProductionReport(report([row,row]),catalog,src([receipt]))[0].match.mode,'duplicate-input')
})
test('source stage classification preserves workshop and intermediate/final distinction',()=>{
 assert.equal(sourceStage({center:'1002',final:0}),'cut')
 assert.equal(sourceStage({center:'1005',final:0}),'work')
 assert.equal(sourceStage({center:'1005',final:1}),'pack')
 assert.equal(sourceStage({center:'1011',final:0}),'work')
 assert.equal(websiteStage({station:'41'},{kind:'other'}),null)
 assert.equal(websiteStage({stage:'cut'},{kind:'packing'}),'cut')
})

test('actual production on Sepidar order is independent from requested quantity and receipt',()=>{
 const r=compareProductionReport(report(),catalog,{...src([], [order]),actualOrders:[{...receipt,requested:2500,quantity:2475}]})[0]
 assert.equal(r.actualOrder.status,'exact');assert.equal(r.order.status,'different');assert.equal(r.receipt.status,'not-found')
})

test('positioned PDF table recovers split names, explicit metadata above header',()=>{
 const lines=[
  {items:[{x:500,s:'تاریخ: ۱۴۰۵/۱۰/۰۶'},{x:300,s:'کارگاه: ۱'},{x:100,s:'مرحله: برش'}]},
  {items:[{x:500,s:'نام کالا'},{x:250,s:'تعداد'},{x:100,s:'واحد'}]},
  {items:[{x:520,s:'برش گان'},{x:480,s:'بیمار MRI'},{x:250,s:'2475'},{x:100,s:'عدد'}]}
 ]
 const parsed=reportSheetRows(reportPdfPositionedRows(lines))
 assert.deepEqual(parsed,{date:'1405/10/06',shop:'1',stage:'cut',rows:[{name:'برش گان بیمار MRI',code:'',quantity:2475,unit:'عدد'}]})
})

test('Persian numerals and dimension symbols normalize but conflicting dimensions never exact',()=>{
 const name='برش شان ۱۵۰×۱۵۰ آبی روشن تک لایه ۵۰ گرم'
 const r={name,code:null,quantity:10,unit:'عدد'}
 const m={...receipt,code:'2130018',quantity:10}
 assert.equal(compareProductionReport(report([r]),catalog,src([m]))[0].receipt.status,'exact')
 assert.equal(compareProductionReport(report([{...r,name:name.replace('۱۵۰×۱۵۰','۱۵۰×۱۶۰')}]),catalog,src([m]))[0].receipt.status,'unresolved')
})
