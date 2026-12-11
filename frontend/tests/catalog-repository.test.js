import test from 'node:test'
import assert from 'node:assert/strict'
import {CATALOG_READ_QUERIES,readCatalogTables} from '../server/repositories/catalog-repository.js'

test('catalogue repository preserves four D1 reads and their order',async()=>{
 const prepared=[],requests=[]
 const db={
  prepare(sql){prepared.push(sql);return {sql}},
  async batch(statements){
   requests.push(statements)
   return statements.map((stmt,i)=>({results:[{source:i,sql:stmt.sql}]}))
  }
 }
 const rows=await readCatalogTables(db)
 assert.deepEqual(prepared,CATALOG_READ_QUERIES)
 assert.equal(requests.length,1)
 assert.equal(requests[0].length,4)
 assert.deepEqual(Object.keys(rows),['updates','visibility','prices','profiles'])
 assert.deepEqual([rows.updates[0].source,rows.visibility[0].source,rows.prices[0].source,rows.profiles[0].source],[0,1,2,3])
})
test('incomplete batch is rejected rather than showing an empty catalogue',async()=>{
 const db={prepare:sql=>({sql}),batch:async()=>[{results:[]}]}
 await assert.rejects(()=>readCatalogTables(db),/Incomplete catalogue data/)
})
