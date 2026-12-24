import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {publicCatalog,mergeCatalog} from '../server/utils/catalog-control.js'
import {registrationSeed} from '../server/utils/registration-seed.js'
import {sabaGoods} from '../server/utils/saba-goods.js'
import {plannerCatalog,productionCodeForCatalogId} from '../server/saba/planner-catalog.mjs'
import {normalizeCustomerOrder,attachCustomerProducts,customerOrderUnit,manualCapacityOverride,commercialDemandLines} from '../shared/saba-customer-production-order.mjs'
import {insertCommercialDemandSql,approveCustomerOrderSql,commercialDemandArgs,insertReviewAuditSql,reviewAuditArgs} from '../server/utils/saba-customer-commercial-review.mjs'
const schema=readFileSync(new URL('../../backend/saba-customer-production-orders.sql',import.meta.url),'utf8')
test('isolated customer scenario: 5 complete sets, then pending +2 sets +1 pillowcase, approval yields 7 and 1 exactly',()=>{
 const db=new DatabaseSync(':memory:');db.exec(schema)
 // Actual approved public IDs and explicit production crosswalk, but all customer
 // requests, date, synthetic master eligibility and quantities are test fixtures.
 const publicProducts=publicCatalog(mergeCatalog([],[],[]))
 const set=publicProducts.find(p=>p.id===2078834),pillow=publicProducts.find(p=>p.id===2078798)
 assert.equal(customerOrderUnit(set),'ست');assert.equal(customerOrderUnit(pillow),'عدد')
 const master=[{code:'4010001',name:'ست گان بیمار آبی',group_name:'ست گان ها',active:1,saleable:1,unit:'عدد'},{code:'3050001',name:'روبالشتی 50*70',group_name:'روبالشتی ها',active:1,saleable:1,unit:'عدد'}]
 const goods=plannerCatalog(master,sabaGoods,registrationSeed)
 const mapping=new Map([set,pillow].map(p=>[p.id,{...goods.find(g=>g.code===productionCodeForCatalogId(p.id)),publicUnit:customerOrderUnit(p),publicName:p.name}]))
 const today='1405/10/04',due='1405/10/12',base={version:1,customer:'مشتری آزمایشی',phone:'09120000000',deliveryDate:due,note:''}
 const input=(id,lines)=>attachCustomerProducts(normalizeCustomerOrder({...base,id,lines},today),publicProducts)
 const first=input('00000000-0000-4000-8000-000000000001',[{productId:set.id,quantity:5}])
 const second=input('00000000-0000-4000-8000-000000000002',[{productId:set.id,quantity:2},{productId:pillow.id,quantity:1}])
 assert.equal(first.lines[0].unit,'ست');assert.equal(second.lines[1].unit,'عدد')
 const pending=r=>db.prepare("INSERT INTO saba_customer_order_requests_v1(request_id,request_hash,received,received_date,status,revision,payload) VALUES(?,?,?,?,'pending',1,?)").run(r.id,'synthetic-hash',1,today,JSON.stringify(r))
 const totals=()=>Object.fromEntries(db.prepare("SELECT product_code,unit,sum(quantity) quantity FROM saba_commercial_demand_v1 GROUP BY product_code,unit ORDER BY product_code").all().map(r=>[r.product_code+'|'+r.unit,r.quantity]))
 const approve=r=>{const ls=commercialDemandLines(r,mapping,due,today,false);assert.ok(ls);db.exec('BEGIN');const changes=ls.map(l=>db.prepare(insertCommercialDemandSql).run(...commercialDemandArgs(r.id,l,2,1)).changes);const audit=db.prepare(insertReviewAuditSql).run(...reviewAuditArgs(r.id,1,2,'approved',manualCapacityOverride({manualOverride:true,overrideReason:'سناریوی آزمایشی ظرفیت نامعلوم'}))).changes;const state=db.prepare(approveCustomerOrderSql).run(r.id,1).changes;db.exec('COMMIT');return [...changes,audit,state]}
 pending(first);assert.deepEqual(totals(),{});assert.deepEqual(approve(first),[1,1,1]);assert.deepEqual(totals(),{'4010001|ست':5})
 pending(second);assert.deepEqual(totals(),{'4010001|ست':5});assert.deepEqual(approve(second),[1,1,1,1]);assert.deepEqual(totals(),{'3050001|عدد':1,'4010001|ست':7})
 assert.deepEqual(approve(second),[0,0,0,0]);assert.deepEqual(totals(),{'3050001|عدد':1,'4010001|ست':7})
 assert.equal(db.prepare('SELECT count(*) n FROM saba_customer_order_review_audit_v1').get().n,2);assert.ok(!JSON.stringify(db.prepare('SELECT * FROM saba_commercial_demand_v1').all()).includes(base.phone));db.close()
})
