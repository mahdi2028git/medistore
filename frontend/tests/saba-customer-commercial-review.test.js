import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {insertCommercialDemandSql,approveCustomerOrderSql,rejectCustomerOrderSql,commercialDemandArgs} from '../server/utils/saba-customer-commercial-review.mjs'
const schema=readFileSync(new URL('../../backend/saba-customer-production-orders.sql',import.meta.url),'utf8')
test('additive schema and transactional exact request approval are idempotent and private',()=>{
 const db=new DatabaseSync(':memory:');db.exec(schema);db.exec(schema)
 const insert=db.prepare("INSERT INTO saba_customer_order_requests_v1(request_id,request_hash,received,received_date,status,revision,payload) VALUES(?,?,?,?,'pending',1,?)")
 insert.run('request-a','hash',1,'1405/10/04',JSON.stringify({customer:'PRIVATE',phone:'PRIVATE',lines:[]}))
 insert.run('request-b','hash',2,'1405/10/04','{}')
 const line={line:1,shop:'1',code:'example',name:'sample',unit:'ست',quantity:500,dueDate:'1405/10/10',urgent:true,kind:'customer-order'}
 db.exec('BEGIN');assert.equal(db.prepare(insertCommercialDemandSql).run(...commercialDemandArgs('request-a',line,10,1)).changes,1);assert.equal(db.prepare(approveCustomerOrderSql).run('request-a',1).changes,1);db.exec('COMMIT')
 db.exec('BEGIN');assert.equal(db.prepare(insertCommercialDemandSql).run(...commercialDemandArgs('request-a',line,11,1)).changes,0);assert.equal(db.prepare(approveCustomerOrderSql).run('request-a',1).changes,0);db.exec('COMMIT')
 assert.equal(db.prepare(rejectCustomerOrderSql).run('request-a',1).changes,0);assert.equal(db.prepare(rejectCustomerOrderSql).run('request-b',1).changes,1)
 const demand=db.prepare('SELECT * FROM saba_commercial_demand_v1').all();assert.equal(demand.length,1);assert.equal(demand[0].quantity,500);assert.ok(!JSON.stringify(demand).includes('PRIVATE'))
 db.close()
})
test('transaction failure rolls back partial demand and keeps pending',()=>{
 const db=new DatabaseSync(':memory:');db.exec(schema)
 db.prepare("INSERT INTO saba_customer_order_requests_v1(request_id,request_hash,received,received_date,status,revision,payload) VALUES('request-a','hash',1,'1405/10/04','pending',1,'{}')").run()
 const line={line:1,shop:'1',code:'x',name:'sample',unit:'عدد',quantity:1,dueDate:'1405/10/10',urgent:false,kind:'customer-order'}
 db.exec('BEGIN');db.prepare(insertCommercialDemandSql).run(...commercialDemandArgs('request-a',line,10,1));assert.throws(()=>db.prepare(insertCommercialDemandSql).run(...commercialDemandArgs('request-a',line,10,1)));db.exec('ROLLBACK')
 assert.equal(db.prepare('SELECT count(*) n FROM saba_commercial_demand_v1').get().n,0)
 assert.equal(db.prepare("SELECT status FROM saba_customer_order_requests_v1 WHERE request_id='request-a'").get().status,'pending')
 db.close()
})
