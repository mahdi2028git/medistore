import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const body=readFileSync(new URL('../server/api/orders.post.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export default defineEventHandler','return defineEventHandler');

function fixture(src){
 const state={user:{id:1},body:{items:[{product_id:7,quantity:3}],request_key:'12345678-1234-4234-8234-123456789abc'},existing:null,created:0,fail:false,replayOnFail:false,status:null};
 const db={prepare(sql){return {sql,args:[],bind(...args){this.args=args;return this}}},async batch(queries){if(state.fail){if(state.replayOnFail)state.existing={id:'scoped-order',status:'pending',replayed:true};throw Error('network or transaction failure')}state.created++;state.queries=queries;state.existing={id:'scoped-order',status:'pending',replayed:true}}};
 const names=['defineEventHandler','currentUser','createError','readBody','validRequestKey','getDB','orderRequestId','findExistingOrder','publicCatalog','readCatalog','setResponseStatus'];
 const args=[x=>x,async()=>state.user,x=>Object.assign(Error(x.statusMessage),x),async()=>state.body,k=>typeof k==='string'&&k.length===36,()=>db,async()=> 'scoped-order',async()=>state.existing,rows=>rows.filter(p=>p.visible&&p.approved),async()=>[{id:7,name:'approved',visible:true,approved:true,orderable:true},{id:8,name:'hidden',visible:false,approved:true,orderable:true},{id:9,name:'readonly',visible:true,approved:true,orderable:false}],(_,n)=>{state.status=n}];
 return {state,run:new Function(...names,src)(...args)};
}

test('order handler enforces access, visibility, quantity and retry',async()=>{
 const {state,run}=fixture(body);
 state.user=null;await assert.rejects(run({}),e=>e.statusCode===401);state.user={id:1};
 for(const items of [[],[{product_id:7,quantity:0}],[{product_id:7,quantity:1.5}],[{product_id:7,quantity:1001}],[{product_id:7,quantity:1},{product_id:7,quantity:1}],[{product_id:8,quantity:1}],[{product_id:9,quantity:1}],[{product_id:999,quantity:1}]]){
  state.body.items=items;await assert.rejects(run({}),e=>e.statusCode===400);
 }
 state.body.items=[{product_id:7,quantity:3}];state.body.request_key='bad';await assert.rejects(run({}),e=>e.statusCode===400);state.body.request_key='12345678-1234-4234-8234-123456789abc';
 assert.equal(state.created,0);
 const r=await run({});assert.equal(r.id,'scoped-order');assert.equal(state.status,201);assert.equal(state.created,1);
 assert.equal(state.queries.length,3);assert.deepEqual(state.queries[2].args,['scoped-order',7,3]);
 assert.equal((await run({})).replayed,true);assert.equal(state.created,1);
 state.existing={conflict:true};await assert.rejects(run({}),e=>e.statusCode===409);assert.equal(state.created,1);
})
test('unknown transaction response recovers only when the existing request is confirmed',async()=>{
 const {state,run}=fixture(body);state.fail=true;
 await assert.rejects(run({}),/transaction failure/);assert.equal(state.created,0);
 state.replayOnFail=true;assert.equal((await run({})).replayed,true);assert.equal(state.created,0);
})
