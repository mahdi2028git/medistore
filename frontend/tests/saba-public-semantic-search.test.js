import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {safeSemanticQuery,rankSemanticIndex,decodeVector} from '../shared/saba-public-semantic-search.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import {publicEmbeddingIndex} from '../server/utils/saba-public-product-embeddings.mjs'
import {runPublicSemanticSearch,reserveSemanticSql,publicSemanticDailyLimit} from '../server/utils/saba-public-semantic-service.mjs'
import {publicSemanticBenchmark} from './fixtures/saba-public-semantic-queries.mjs'
const catalog=publicEmbeddingIndex.map(r=>({id:r.id,name:r.name,model:r.text}))
const hits=(items,expected)=>items.findIndex(x=>expected.includes(x.id))+1
test('measured neural index contains only 23 public IDs, 1024 dimensions, no commercial data',()=>{assert.equal(publicEmbeddingIndex.length,23);assert.ok(publicEmbeddingIndex.every(r=>Object.keys(r).every(k=>['id','name','text','vector'].includes(k))&&decodeVector(r.vector)?.length===1024))})
test('privacy and product constraint guards reject codes, contacts, arbitrary names/PII; safe typo is canonical',()=>{for(const q of ['2078033','گان بیمار علی رضایی 00000000000','نام مشتری نمونه','گان example@example.com','ساک دستی عرفان','https://example.com','گان 1234 5678 9012'])assert.equal(safeSemanticQuery(q),null);assert.equal(safeSemanticQuery('روبلاشی ۵۰×۷۰'),'روبالشی 50 × 70');assert.equal(safeSemanticQuery('شان سوراخ دار جراحی ۶۰ در ۶۰'),'شان پرفوره جراحی 60 × 60')})
test('reproducible genuine BGE-M3 benchmark; lexical priority, meaningful held-out gain',()=>{
 const groups={}
 for(const r of publicSemanticBenchmark){const l=rankProducts(catalog,r.query),n=r.vector?rankSemanticIndex(publicEmbeddingIndex,r.query,decodeVector(r.vector)):[],hybrid=l.length?l:n;const row=groups[r.group]??={count:0,lex3:0,hybrid3:0};row.count++;const a=hits(l,r.expected),b=hits(hybrid,r.expected);if(a&&a<=3)row.lex3++;if(b&&b<=3)row.hybrid3++}
 assert.equal(groups.development.count,15);assert.equal(groups.heldout.count,12)
 assert.ok(groups.development.hybrid3>=13&&groups.development.hybrid3>groups.development.lex3)
 assert.ok(groups.heldout.hybrid3>=11&&groups.heldout.hybrid3>groups.heldout.lex3)
})
test('provider call only for safe product query, cached result free, budget exhausted or errors lexical fallback',async()=>{
 const q=publicSemanticBenchmark.find(r=>r.query==='لباس مادر برای شیر دادن'),v=Array.from(decodeVector(q.vector));let calls=0,reservations=0,received
 const ai={run:async(model,input)=>{calls++;received=input;assert.equal(model,'@cf/baai/bge-m3');return {data:[v]}}}
 const opts={query:q.query,ai,enabled:true,reserve:async()=>{reservations++;return true}}
 let r=await runPublicSemanticSearch({...opts,enabled:false});assert.equal(r.mode,'lexical');assert.equal(calls,0)
 r=await runPublicSemanticSearch({...opts,query:'گان نام مشتری ناشناس 00000000000'});assert.equal(r.mode,'lexical');assert.equal(calls,0)
 r=await runPublicSemanticSearch({...opts,reserve:async()=>false});assert.equal(r.mode,'lexical');assert.equal(calls,0)
 r=await runPublicSemanticSearch(opts);assert.equal(r.mode,'semantic');assert.equal(r.ids[0].id,2078897);assert.deepEqual(received,{text:['لباس مادر برای شیردهی']})
 const cached=await runPublicSemanticSearch({...opts,readCache:async()=>r});assert.deepEqual(cached,r);assert.equal(calls,1);assert.equal(reservations,1)
 assert.equal((await runPublicSemanticSearch({...opts,ai:{run:async()=>{throw Error('quota')}}})).mode,'lexical')
})
test('daily AI budget is a hard atomic cap and a new day gets independent counter',()=>{
 assert.equal(publicSemanticDailyLimit,250);const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE saba_public_semantic_budget_v1(day TEXT PRIMARY KEY,used INTEGER NOT NULL)')
 const reserve=(day)=>db.prepare(reserveSemanticSql).run(day,2).changes
 assert.equal(reserve('2026-12-25'),1);assert.equal(reserve('2026-12-25'),1);assert.equal(reserve('2026-12-25'),0);assert.equal(reserve('2026-12-26'),1);db.close()
})
