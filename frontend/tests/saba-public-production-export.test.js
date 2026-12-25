import test from 'node:test'
import assert from 'node:assert/strict'
import {publicProductionPlan} from '../shared/saba-public-production-export.mjs'
import {productionWorkbook,printableProduction} from '../shared/saba-production-export.mjs'
import {unzipSync,strFromU8} from 'fflate'
const row=(date,workshop,quantity,stage='cut',unit='عدد')=>({date,workshop,customer:'SECRET_CUSTOMER',actualTotals:[{stage,unit,quantity,productCode:'SECRET_SKU'}]})
const snapshot={asOf:'1405/09/29',rows:[row('1405/08/02','1',100),row('1405/08/03','1',200),row('1405/09/01','1',300),row('1405/09/02','1',600),row('1405/09/01','2',99999),row('1405/10/04','1',99999),row('1405/10/05','1',123)]}
const input={snapshot,shop:'1',month:'1405/10',today:'1405/10/05',workingDays:['1405/10/04','1405/10/05','1405/10/06','1405/10/16']}
test('public export uses working days and identical proposed upper half means, separate actual',()=>{
 const sheets=publicProductionPlan(input),d=sheets.at(-1).rows
 assert.equal(d[1][0],'1405/10/05'); assert.equal(d[1][3],450);assert.equal(d[1][4],123)
 assert.equal(d[2][4],'ثبت نشده');assert.ok(!d.some(r=>r[0]==='1405/10/04'||r[0]==='1405/10/16'))
 assert.ok(!JSON.stringify(sheets).includes('SECRET'));assert.ok(!JSON.stringify(sheets).includes('99999'))
 const historical=publicProductionPlan({...input,month:'1405/09',workingDays:['1405/09/01','1405/09/02']})
 assert.equal(historical.at(-1).rows[1][3],'ثبت نشده');assert.equal(historical.at(-1).rows[1][4],300)
})
test('public plan is genuine RTL XLSX and safely printable PDF',()=>{
 const sh=publicProductionPlan(input),z=unzipSync(productionWorkbook(sh)),xml=strFromU8(z['xl/worksheets/sheet4.xml'])
 assert.match(xml,/rightToLeft="1"/);assert.match(xml,/<v>450<\/v>/);assert.doesNotMatch(xml,/SECRET|1405\/10\/04/)
 const html=printableProduction(sh,'1','1405/10');assert.match(html,/dir="rtl"/);assert.doesNotMatch(html,/SECRET|1405\/10\/04/)
})
