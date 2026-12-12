import app from './index.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec("CREATE TABLE IF NOT EXISTS saba_developer_todo (id TEXT PRIMARY KEY, area TEXT NOT NULL, message TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'new' CHECK(state IN ('new','review','done','closed')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, source_hash TEXT NOT NULL DEFAULT '')")
const env={DB:{prepare(q){return {bind(...v){const s=db.prepare(q);return {first:()=>s.get(...v),run:()=>({meta:s.run(...v)}),all:()=>({results:s.all(...v)})}}}}},IMED_MANAGER:{fetch:async()=>Response.json({role:'admin'})}}
const sent=[];env.EMAIL={send:async m=>{sent.push(m);return {messageId:'test'}}};env.SUPPORT_NOTIFY_TO='owner@example.test'
const origin='https://meditoos.ir',go=(suffix='',data,cookie='',site=origin)=>app.fetch(new Request(origin+'/contact'+suffix,{method:data?'POST':'GET',headers:{cookie,origin:site,'content-length':'240'},body:data?new URLSearchParams(data):undefined}),env)
const key=crypto.randomUUID(),d={key,area:'تولیدیار صبا',message:'<script>test</script>'},cookie='imed_session='+'a'.repeat(25)
assert.match(await(await go('?from=saba')).text(),/selected>تولیدیار/)
assert.equal((await go('/todo')).status,403)
assert.equal((await go('',d,'','https://other.invalid')).status,403)
assert.equal((await go('',{...d,message:' '})).status,400)
for(let i=0;i<2;i++)assert.equal((await go('',d)).status,200)
assert.equal(db.prepare('select count(*) n from saba_developer_todo').get().n,1)
assert.equal(sent.length,1);assert.equal(sent[0].to,'owner@example.test');assert.ok(sent[0].text.includes(key));assert.ok(!sent[0].text.includes(d.message))
assert.match(await(await go('/todo',null,cookie)).text(),/&lt;script&gt;/)
assert.equal((await go('/todo',{key,state:'done'},cookie)).status,303)
assert.equal(db.prepare('select state from saba_developer_todo').get().state,'done')
for(let i=0;i<8;i++)assert.equal((await go('',{...d,key:crypto.randomUUID()})).status,i===7?429:200)
console.log('PASS')