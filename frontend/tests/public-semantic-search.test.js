import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {searchCandidates,normalizedVector,boundedSemanticSearch,boundedPreparedSemanticSearch,semanticRank,model} from '../server/utils/public-semantic-search.mjs'
const rows=[
 {id:1,name:'گان بیمار',group:'پوشاک پزشکی',orderable:true},
 {id:2,name:'گان بیمار جراحی',group:'پوشاک پزشکی',orderable:true},
 {id:3,name:'روبالشی',group:'پوشاک پزشکی',orderable:true},
 {id:4,name:'گان بیمار',group:'پوشاک پزشکی',orderable:false},
 {id:5,name:'گان اطفال',group:'پوشاک پزشکی',orderable:true,specs:[{label:'مدل',value:'اطفال'}]}
]
const vec=(a,b)=>Array.from({length:1024},(_,i)=>i===0?a:i===1?b:0)
function database(){
 const sql=new DatabaseSync(':memory:')
 sql.exec('CREATE TABLE meditoos_search_vector_cache(cache_key TEXT PRIMARY KEY,vector TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE meditoos_search_budget(day TEXT PRIMARY KEY,calls INTEGER NOT NULL,input_bytes INTEGER NOT NULL)')
 return {sql,db:{prepare(s){const p=sql.prepare(s);let args=[];const q={bind(...v){args=v;return q},async first(){return p.get(...args)},async run(){return p.run(...args)}};return q}}}
}
test('exact constraints, unknown text and private or unrelated products never enter inference',()=>{
 for(const q of ['گان ۳۸ گرم','گان ۱۲۳۴۵۶۷','گان اطفال','گان آبی','گان مهدی','گان abc','گان @test','گان','پوشاک پزشکی'])assert.equal(searchCandidates(rows,q),null,q)
 assert.deepEqual(searchCandidates(rows,'گان بیمار').candidates.map(r=>r.id).sort(),[1,2])
 const similar=searchCandidates(rows,'گان بیمارستانی');assert.equal(similar.mode,'similar');assert.deepEqual(similar.candidates.map(r=>r.id),[1,2,5])
 assert.equal(normalizedVector([1]),null);assert.equal(normalizedVector(vec(0,0)),null);assert.equal(normalizedVector(vec(Infinity,0)),null)
})
test('real model invocation shape, semantic order, hashed cache, strict daily cap and fallback',async()=>{
 const {sql,db}=database();let calls=0
 const ai={run:async(m,{text})=>{calls++;assert.equal(m,model);assert.equal(text[0],'گان بیمار');assert(text.every(x=>typeof x==='string'&&x.length<=200));return {data:[vec(1,0),vec(.7,.7),vec(1,0)]}}}
 const input={enabled:'1',rows,query:'گان بیمار',db,ai,now:Date.UTC(2026,11,25,10)}
 assert.deepEqual(await boundedSemanticSearch({...input,enabled:'0'}),{mode:'lexical',ids:[]});assert.equal(calls,0)
 const r=await boundedSemanticSearch(input);assert.equal(r.mode,'rerank');assert.equal(r.ids.length,2);assert.equal(calls,1)
 assert.deepEqual(await boundedSemanticSearch(input),r);assert.equal(calls,1)
 const stored=sql.prepare('SELECT cache_key,vector FROM meditoos_search_vector_cache').all()
 assert(stored.every(x=>/^[a-f0-9]{64}$/.test(x.cache_key)&&!x.vector.includes('گان')))
 sql.prepare('UPDATE meditoos_search_budget SET calls=60').run()
 assert.deepEqual(await boundedSemanticSearch({...input,query:'گان بیمارستانی'}),{mode:'lexical',ids:[]});assert.equal(calls,1)
 sql.close()
})
test('similar suggestions strictly separate, minimum score and category anchor; malformed AI response fails closed',async()=>{
 const {db,sql}=database();const input={enabled:'1',rows,query:'گان بیمارستانی',db,now:Date.UTC(2026,11,25,10)}
 const r=await boundedSemanticSearch({...input,ai:{run:async()=>({data:[vec(1,0),vec(1,0),vec(.3,.9),vec(.2,.9)]})}})
 assert.deepEqual(r,{mode:'similar',ids:[1]})
 assert.deepEqual(await boundedSemanticSearch({...input,query:'گان پزشکی',ai:{run:async()=>({data:[]})}}),{mode:'lexical',ids:[]});sql.close()
})

test('calibrated observed similarities are not universal semantic matches',()=>{
 // Real measured BGE-M3 synthetic Persian similarity values supplied by the owner-side test;
 // unit vectors recreate these cosine values, not the original provider vectors.
 const measured=x=>normalizedVector(vec(x,Math.sqrt(1-x*x)))
 const gownScope={mode:'similar',candidates:[rows[0],rows[1],rows[4]]}
 assert.deepEqual(semanticRank(gownScope,[vec(1,0),measured(.558),measured(.701),measured(.565)]),{mode:'similar',ids:[2]})
 // A high unrelated score (.662 pillowcase for hospital garment) is insufficient:
 // generic-only wording lacks a category anchor and must not enter inference.
 assert.equal(searchCandidates(rows,'لباس بیمارستانی بیمار'),null)
})

test('identical safe terms are cached separately by public and workshop namespace but share budget',async()=>{
 const {db,sql}=database();let calls=0
 const scope=searchCandidates(rows,'گان بیمار'),ai={run:async(_,x)=>{calls++;return {data:x.text.map(()=>vec(1,0))}}}
 const input={enabled:'1',scope,db,ai,now:Date.UTC(2026,11,25,11)}
 await boundedPreparedSemanticSearch({...input,namespace:'public'})
 await boundedPreparedSemanticSearch({...input,namespace:'workshop-1|11|cut'})
 await boundedPreparedSemanticSearch({...input,namespace:'workshop-2|31|cut'})
 await boundedPreparedSemanticSearch({...input,namespace:'workshop-1|11|cut'})
 assert.equal(calls,3);assert.equal(sql.prepare('SELECT calls FROM meditoos_search_budget').get().calls,3)
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM meditoos_search_vector_cache').get().n,9)
 assert.deepEqual(await boundedPreparedSemanticSearch({...input,namespace:'unsafe'}),{mode:'lexical',ids:[]});sql.close()
})
