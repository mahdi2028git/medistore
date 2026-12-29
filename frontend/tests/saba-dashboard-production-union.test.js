import test from 'node:test'
import assert from 'node:assert/strict'
import {registeredProductionUnion,registeredProductTotals} from '../shared/saba-dashboard-production-union.mjs'
const today='1405/10/09',shop='1'
const order=(id,date,code,qty,center='1005',final=1,unit='عدد')=>({workshop:shop,fiscal_period:'1',order_id:id,order_number:id,order_date:date,product_code:code,product_name:code,center_code:center,final_equivalent:final,display_unit:unit,actual_production:qty})
const receipt=(o,date,qty)=>({...o,receipt_date:date,receipt_quantity:qty})
const paper=(date,code,quantity,status='missing',stage='pack')=>({shop,date,precision:'day',status:'checked',stage,rows:[{code,name:code,unit:'عدد',quantity,dailyConfirmed:true,sepidarStatus:status}]})
test('actual orders enter the dashboard even before receipts, and a linked receipt is not a second output',()=>{
 const cut=order('392','1405/10/07','2040027',7385,'1002',0),sheet=order('393','1405/10/07','3060005',900),gown=order('404','1405/10/07','3010026',1050)
 const set=order('395','1405/10/06','4020002',1200,'1005',1,'ست')
 const result=registeredProductionUnion({orders:[cut,sheet,gown,set],receipts:[receipt(sheet,'1405/10/08',900),receipt(set,'1405/10/07',1200)],paper:[paper('1405/10/07','3060005',900,'registered')],shop,today})
 assert.equal(result.rows.filter(x=>x.date==='1405/10/07').length,3)
 assert.equal(result.rows.find(x=>x.code==='2040027').quantity,7385)
 assert.equal(result.rows.find(x=>x.code==='4020002').date,'1405/10/06')
 assert.equal(registeredProductTotals(result.rows,'1405/10').find(x=>x.code==='3060005').total,900)
})
test('paper-only actual rows are included once, corrected dates move accounting evidence, and operations and voids are excluded',()=>{
 const o=order('378','1405/10/06','4100002',250)
 const p=paper('1405/10/07','4100001',60)
 const result=registeredProductionUnion({orders:[o],paper:[p,paper('1405/10/07','4100001',60,'review'),{...paper('1405/10/08','7020001',60),operationOnly:true},{...paper('1405/10/07','X',218),status:'voided'}],received:[{shop,date:'1405/10/07',status:'approved',rows:[{code:'4100001',unit:'عدد',quantity:120,stage:'pack'}]},{shop,date:'1405/10/07',status:'pending',rows:[{code:'PENDING',unit:'عدد',quantity:10,stage:'pack'}]}],overrides:[{id:'378',registeredDate:'1405/10/06',paperDate:'1405/10/05',orderNumber:'378',code:'4100002',unit:'عدد',actual:250}],shop,today})
 assert.equal(result.rows.find(x=>x.code==='4100002').date,'1405/10/05')
 assert.equal(result.rows.find(x=>x.code==='4100001').quantity,120)
 assert.ok(!result.rows.some(x=>['7020001','X','PENDING'].includes(x.code)))
})
