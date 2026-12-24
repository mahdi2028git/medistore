import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readPlannerGoods} from '../server/utils/saba-planner-goods.js'
import {readFileSync} from 'node:fs'
test('linear snapshot membership equals old correlated query for duplicates, missing and leading-zero codes',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE goods_master(code TEXT,name TEXT,group_name TEXT,unit TEXT,active INT,saleable INT); CREATE TABLE saba_sepidar_goods_snapshot(code TEXT); INSERT INTO goods_master VALUES('001','one','g','عدد',1,0),('002','two','g','عدد',1,1),('003','three','g','ست',1,0); INSERT INTO saba_sepidar_goods_snapshot VALUES('001'),('001'),('003'),(NULL),('1')")
 const old=sql.prepare("SELECT g.code,g.name,g.group_name,g.unit,g.active,g.saleable,EXISTS(SELECT 1 FROM saba_sepidar_goods_snapshot s WHERE s.code=g.code) AS snapshot FROM goods_master g ORDER BY g.code").all().map(r=>({...r}))
 const queries=[],db={prepare(statement){queries.push(statement);return {async all(){return {results:sql.prepare(statement).all()}}}}}
 const current=await readPlannerGoods(db)
 assert.deepEqual(current,old)
 assert.equal(queries.length,2);assert.ok(queries.every(q=>!q.includes('EXISTS')))
 const plan=sql.prepare("EXPLAIN QUERY PLAN SELECT EXISTS(SELECT 1 FROM saba_sepidar_goods_snapshot s WHERE s.code=g.code) FROM goods_master g").all();assert.ok(plan.some(p=>p.detail.includes('CORRELATED')))
 sql.close()
})
test('all planner catalog routes use the linear helper; monthly history uses date range predicates',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 for(const p of ['server/api/admin/saba-planner-goods.get.js','server/api/admin/saba-production-settings.put.js']){const c=read(p);assert.ok(c.includes('readPlannerGoods(db)'));assert.doesNotMatch(c,/EXISTS\(SELECT 1 FROM saba_sepidar_goods_snapshot/)}
 const h=read('server/utils/saba-production-history.js');assert.match(h,/order_date>=\? AND order_date<=\?/);assert.match(h,/receipt_date>=\? AND receipt_date<=\?/)
})
