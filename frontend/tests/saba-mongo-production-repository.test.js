import test from 'node:test'
import assert from 'node:assert/strict'
import {createProductionRepository} from '../../backend/saba-mongo-production-repository.mjs'
function memory(){
 const tables=new Map(),clone=x=>JSON.parse(JSON.stringify(x)),matches=(r,q)=>Object.entries(q).every(([k,v])=>r?.[k]===v)
 return {collection(name){if(!tables.has(name))tables.set(name,new Map());const rows=tables.get(name);return {
  async findOne(q){const row=[...rows.values()].find(r=>matches(r,q));return row?clone(row):null},
  async insertOne(x){if(rows.has(x._id)){const e=Error('duplicate');e.code=11000;throw e}rows.set(x._id,clone(x));return {insertedId:x._id}},
  async replaceOne(q,x){const row=[...rows.values()].find(r=>matches(r,q));if(!row)return {matchedCount:0};rows.set(x._id,clone(x));return {matchedCount:1}},
  async updateOne(q,u){const row=[...rows.values()].find(r=>matches(r,q));if(!row)return {matchedCount:0};Object.assign(row,u.$set);for(const [k,v] of Object.entries(u.$inc??{}))row[k]=(row[k]??0)+v;return {matchedCount:1}}
 }},tables}
}
const actor={company:'saba',role:'admin',id:'manager',workshops:['1']}
const policy={isOpen:()=>true,canOrderLine:()=>true,canReportLine:()=>true}
const line={code:'4010001',unit:'ست',stage:'set',quantity:10}
test('intended order create/update/cancel are scoped and revision safe, no hard delete',async()=>{
 const db=memory(),repo=createProductionRepository(db,actor,()=> '2026-12-24T00:00:00Z',policy)
 const saved=await repo.saveIntendedOrder('1','1405/10/05',[line],0)
 assert.equal(saved.revision,1);assert.equal(saved.status,'planned')
 assert.equal(await repo.saveIntendedOrder('1','1405/10/05',[line],0),null)
 const edited=await repo.saveIntendedOrder('1','1405/10/05',[{...line,quantity:12}],1)
 assert.equal(edited.revision,2);assert.equal(edited.lines[0].quantity,12)
 assert.equal(await repo.cancelIntendedOrder('1','1405/10/05',1),false)
 assert.equal(await repo.cancelIntendedOrder('1','1405/10/05',2),true)
 assert.equal((await repo.getIntendedOrder('1','1405/10/05')).status,'cancelled')
 assert.equal(db.tables.get('production_orders').size,1)
 await assert.rejects(repo.saveIntendedOrder('2','1405/10/05',[line],0),/forbidden/)
 await assert.rejects(createProductionRepository(db,{...actor,company:'mihan'}).getIntendedOrder('1','1405/10/05'),/forbidden/)
 await assert.rejects(repo.saveIntendedOrder('1','1405/10/06',[line,line],0),/duplicate/)
 await assert.rejects(repo.saveIntendedOrder('1','1405/10/04',[line],0),/closed_or_past/)
 assert.ok(!db.tables.has('inventory'))
})
test('actual reports remain pending until scoped review; exact duplicate is idempotent and conflicting source rejected',async()=>{
 const db=memory(),repo=createProductionRepository(db,actor,()=> '2026-12-26T12:00:00Z',policy)
 await assert.rejects(repo.createPendingReport('1','1405/10/06',{source:'website',sourceId:'future',rows:[line]}),/future_actual_report/)
 const report={source:'website',sourceId:'r1',rows:[{...line,quantity:0}]}
 const a=await repo.createPendingReport('1','1405/10/05',report)
 assert.equal(a.status,'pending');assert.equal(a.rows[0].quantity,0)
 const again=await repo.createPendingReport('1','1405/10/05',report);assert.equal(again._id,a._id)
 assert.equal(await repo.createPendingReport('1','1405/10/05',{...report,rows:[line]}),null)
 assert.equal(await repo.reviewPendingReport('1','1405/10/05',{source:'website',sourceId:'r1',expectedRevision:0,status:'approved'}),false)
 assert.equal(await repo.reviewPendingReport('1','1405/10/05',{source:'website',sourceId:'r1',expectedRevision:1,status:'approved'}),true)
 assert.equal(await repo.reviewPendingReport('1','1405/10/05',{source:'website',sourceId:'r1',expectedRevision:2,status:'rejected'}),false)
 assert.equal(db.tables.get('production_reports').size,1)
 assert.ok(!db.tables.has('inventory'))
})
