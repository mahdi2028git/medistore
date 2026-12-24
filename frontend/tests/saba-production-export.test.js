import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {productionExport,productionWorkbook,printableProduction} from '../shared/saba-production-export.mjs'
import {computeOrderPlan} from '../shared/saba-order-plan.mjs'
const start='1405/10/01',date='1405/10/05',rows=[{code:'a',name:'<test> =1+1',unit:'عدد',regular:19,special:0,submitted:true,freeFinished:0,actual:{[date]:{finish:0,cut:0}}}]
const plan=computeOrderPlan({rows,from:date,closed:[]},start)
const sheets=productionExport({shop:'1',month:'1405/10',start,calendar:plan.calendar,rows,result:plan.result,asOf:date})
test('actual zero remains numeric, missing remains unknown, date and source preserved',()=>{
 const daily=sheets.find(x=>x.name==='روزانه').rows
 assert.equal(daily.length,31)
 const actual=daily.find(x=>x[0]===date),unknown=daily.find(x=>x[0]==='1405/10/06'),holiday=daily.find(x=>x[0]==='1405/10/16')
 assert.equal(actual[5],1);assert.equal(actual[6],0);assert.equal(actual[7],1);assert.equal(actual[11],'عقب')
 assert.equal(unknown[6],'ثبت نشده');assert.equal(unknown[7],'ثبت نشده')
 assert.equal(holiday[5],'ثبت نشده')
 const month=sheets.find(x=>x.name==='ماهانه').rows[1]
 assert.equal(month[10],1);assert.equal(month[11],0);assert.equal(month[12],-1);assert.equal(month[13],'عقب')
})
test('xlsx is real OOXML ZIP with RTL sheets and safe text',()=>{
 const x=productionWorkbook(sheets),files=unzipSync(x)
 assert.deepEqual(Array.from(x.slice(0,2)),[80,75])
 assert.ok(files['[Content_Types].xml']);assert.ok(files['xl/styles.xml'])
 const workbook=strFromU8(files['xl/workbook.xml']),daily=strFromU8(files['xl/worksheets/sheet4.xml'])
 assert.match(workbook,/روزانه/);assert.match(daily,/rightToLeft="1"/);assert.match(daily,/<v>0<\/v>/);assert.match(daily,/ثبت نشده/)
 assert.match(daily,/&lt;test&gt; =1\+1/);assert.doesNotMatch(daily,/<f>/)
})
test('printable PDF route uses complete printable month content without HTML injection',()=>{
 const html=printableProduction(sheets,'1','1405/10')
 assert.match(html,/dir="rtl"/);assert.match(html,/1405\/10\/16/);assert.match(html,/&lt;test&gt;/);assert.doesNotMatch(html,/<test>/)
})
