import app from './index.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const env={DB:{prepare(q){const build=(v=[])=>({bind(...args){return build(args)},first:()=>db.prepare(q).get(...v),run:()=>({meta:db.prepare(q).run(...v)}),all:()=>({results:db.prepare(q).all(...v)})});return build()}},IMED_MANAGER:{fetch:async()=>Response.json({role:'admin'})}}
const sent=[], pending=[];env.EMAIL={send:async m=>{sent.push(m);return {messageId:'test'}}};env.SUPPORT_NOTIFY_TO='owner@example.test'
const origin='https://meditoos.ir',cookie='imed_session='+'a'.repeat(25),ctx={waitUntil(p){pending.push(p)}}
const go=(suffix='',data,c='',site=origin)=>app.fetch(new Request(origin+'/contact'+suffix,{method:data?'POST':'GET',headers:{cookie:c,origin:site},body:data?new URLSearchParams(data):undefined}),env,ctx)
const key=crypto.randomUUID(),d={key,area:'تولیدیار صبا',message:'<script>test</script>',public_todo:'1'}
assert.match(await(await go('?from=saba')).text(),/selected>تولیدیار/)
assert.equal((await go('/todo')).status,403)
assert.equal((await go('',d,'','https://other.invalid')).status,403)
assert.equal((await go('',{...d,message:' '})).status,400)
for(let i=0;i<2;i++)assert.equal((await go('',d)).status,200)
assert.equal(db.prepare('select count(*) n from saba_developer_todo').get().n,1)
assert.equal(sent.length,1);assert.equal(sent[0].to,'owner@example.test');assert.ok(sent[0].text.includes(key));assert.ok(sent[0].text.includes(d.message))
assert.equal(db.prepare('select email_status from saba_developer_todo').get().email_status,'sent')
assert.equal((await(await go('/notifications',null,cookie)).json()).unread,1)
assert.equal((await go('/notifications')).status,403)
assert.equal((await(await go('/public-todo.json')).json()).length,1)
assert.match(await(await go('/todo',null,cookie)).text(),/&lt;script&gt;/)
assert.match(await(await go('/todo',null,cookie)).text(),/\/contact\/push/)
assert.equal((await go('/todo',{key,state:'done'},cookie)).status,303)
assert.equal((await(await go('/notifications',null,cookie)).json()).unread,0)
const kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
env.PUSH_VAPID_JWK=JSON.stringify(await crypto.subtle.exportKey('jwk',kp.privateKey))
const req=(data,c=cookie,site=origin)=>app.fetch(new Request(origin+'/contact/push-api',{method:'POST',headers:{cookie:c,origin:site,'Content-Type':'application/json'},body:JSON.stringify(data)}),env,ctx)
const endpoint='https://fcm.googleapis.com/fcm/send/test-only'
assert.equal((await req({action:'subscribe',endpoint},'')).status,403)
assert.equal((await req({action:'subscribe',endpoint},cookie,'https://other.invalid')).status,403)
assert.equal((await req({action:'subscribe',endpoint:'https://127.0.0.1/secret'})).status,400)
assert.equal((await go('/push')).status,403)
assert.equal((await go('/push',null,cookie)).status,200)
assert.equal((await go('/push-sw.js')).status,200)
const client=await (await go('/push-client.js')).text()
assert.ok(client.includes("?'ارتباط با سامانه برقرار نشد':"))
assert.ok(!client.includes('test(e.message)?e.message:'))
assert.equal((await(await go('/push-api',null,cookie)).json()).key.length,87)
assert.equal((await req({action:'subscribe',endpoint})).status,200)
assert.equal((await req({action:'subscribe',endpoint})).status,200)
assert.equal(db.prepare('select count(*) n from meditoos_push_subscriptions').get().n,1)
let pushes=0;const actualFetch=globalThis.fetch
globalThis.fetch=async (url,options)=>{assert.equal(url,endpoint);assert.equal(options.method,'POST');assert.match(options.headers.Authorization,/^vapid t=/);assert.equal(options.body,undefined);pushes++;return new Response(null,{status:201})}
try{
 assert.equal((await(await req({action:'test',endpoint})).json()).accepted,true)
 assert.equal((await req({action:'test',endpoint})).status,429)
 assert.equal((await go('',{...d,key:crypto.randomUUID()})).status,200)
 await Promise.all(pending);assert.equal(pushes,2)
 assert.equal((await req({action:'unsubscribe',endpoint})).status,200)
 assert.equal(db.prepare('select count(*) n from meditoos_push_subscriptions').get().n,0)
 for(let i=0;i<7;i++)assert.equal((await go('',{...d,key:crypto.randomUUID()})).status,i===6?429:200)
 await Promise.all(pending)
}finally{globalThis.fetch=actualFetch}
console.log('PASS: support, email, TODO, counter, admin-only push, subscription, VAPID send, duplicate and unsubscribe')
