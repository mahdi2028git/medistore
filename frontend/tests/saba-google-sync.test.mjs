import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,webcrypto} from 'node:crypto'
import {authSync,parseGoogleSync,persistGoogleSync} from '../shared/saba-google-sync.mjs'
globalThis.crypto ||= webcrypto
const reportId='1'.repeat(32),rowId='2'.repeat(32)
const id=createHash('sha256').update(JSON.stringify([reportId,rowId])).digest('hex')
const record={id,shop:1,date:'1405/10/02',station:'13',productCode:'3010001',unit:'عدد',approved:0,reportId,rowId}
const body={version:1,source:'saba-google-v29',records:[record]}
test('bearer is exact and not optional',async()=>{assert.equal(await authSync('x'.repeat(43),'Bearer '+'x'.repeat(43)),true);assert.equal(await authSync('x'.repeat(43),'Bearer '+'y'.repeat(43)),false);assert.equal(await authSync(undefined,undefined),false)})
test('zero approved is distinct from missing and intermediate station rejected',async()=>{const p=await parseGoogleSync(body);assert.equal(p.record.approved,0);assert.equal(await parseGoogleSync({...body,records:[{...record,station:'12'}]}),null);assert.equal(await parseGoogleSync({...body,records:[{...record,approved:null}]}),null);assert.equal(await parseGoogleSync({...body,extra:1}),null);assert.equal(p.hash,createHash('sha256').update(JSON.stringify(record)).digest('hex'))})
test('repeat and conflicting content do not duplicate or overwrite',async()=>{let existing=null;const db={prepare:sql=>({run:async()=>({}),bind(...args){return {run:async()=>{if(existing)return{meta:{changes:0}};existing=args;return{meta:{changes:1}}},first:async()=>existing?{payload_hash:existing[1]}:null}}})};const parsed=await parseGoogleSync(body);assert.equal((await persistGoogleSync(db,parsed,1)).status,'accepted');assert.equal((await persistGoogleSync(db,parsed,2)).status,'duplicate');assert.equal((await persistGoogleSync(db,{...parsed,hash:'changed'},3)).status,'conflict')})
