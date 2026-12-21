import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {paymentAttemptService} from '../server/utils/payping-attempt.mjs'
const ddl=readFileSync(new URL('../../backend/optional-migrations/payping-quote-attempts.sql',import.meta.url),'utf8')
const orderId='6716a65e-5a8b-41fd-92af-8d428a7bb488'
const paymentCode='7a46dc1c-9e45-47c6-816c-c2afcd66eb3b'
const startArgs={orderId,ownerId:1,payer:{identity:'demo@example.org',name:'Demo'}}
function storage() {
 const s=new DatabaseSync(':memory:')
 s.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE orders(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,status TEXT NOT NULL);
 CREATE TABLE order_quotes(order_id TEXT PRIMARY KEY REFERENCES orders(id),amount_rial INTEGER NOT NULL,expires_at TEXT NOT NULL);
 ${ddl}`)
 s.prepare("INSERT INTO orders VALUES (?,1,'approved')").run(orderId)
 s.prepare("INSERT INTO order_quotes VALUES (?,200000,datetime('now','+1 hour'))").run(orderId)
 const db={prepare:sql=>({bind:(...args)=>({
  first:async()=>s.prepare(sql).get(...args)||null,
  run:async()=>({meta:{changes:Number(s.prepare(sql).run(...args).changes)}})
 })})}
 const row=()=>s.prepare('SELECT * FROM order_payment_attempts WHERE order_id=?').get(orderId)
 const expire=()=>s.exec("UPDATE order_quotes SET expires_at=datetime('now','-1 second')")
 return {db,s,row,expire}
}
function setup(overrides={}){
 const x=storage(),calls={create:0,verify:0}
 const provider=(_token,key)=>({
  async create(quote,payer){
   calls.create++;assert.equal(quote.amountRial,200000);assert.equal(payer.identity,'demo@example.org')
   if(overrides.create)return overrides.create(quote,key)
   return {paymentCode,redirectUrl:'https://payping.ir/abc',gatewayAmountToman:20100}
  },
  async verify(attempt,ref){
   calls.verify++;assert.equal(attempt.amountRial,200000);assert.equal(ref,61)
   if(overrides.verify)return overrides.verify(attempt,ref)
   return {kind:'verified',paymentRefId:ref}
  }
 })
 const service=paymentAttemptService({db:x.db,env:overrides.disabled?{}:{PAYPING_ENABLED:'true'},provider,newId:randomUUID})
 const callback=changes=>{
  const r=x.row()
  return {returnKey:r.return_key,form:{status:'1',data:JSON.stringify({amount:20000,paymentCode,clientRefId:r.attempt_id,paymentRefId:61,...changes})}}
 }
 return {...x,...service,calls,callback,handleCallback:service.callback}
}
test('default disabled, wrong owner indistinguishable, expired quote cannot reserve',async()=>{
 const d=setup({disabled:true});assert.equal((await d.start(startArgs)).kind,'disabled');assert.equal(d.row(),undefined)
 const x=setup();assert.equal((await x.start({...startArgs,ownerId:2})).kind,'not-available')
 x.expire();assert.equal((await x.start(startArgs)).kind,'not-available')
 assert.equal(x.calls.create,0);assert.equal(x.row(),undefined)
})
test('unapproved order cannot reserve; external amount input ignored',async()=>{
 const x=setup()
 x.s.exec("UPDATE orders SET status='pending'")
 assert.equal((await x.start({...startArgs,amountRial:10})).kind,'not-available')
 x.s.exec("UPDATE orders SET status='approved'")
 assert.equal((await x.start({...startArgs,amountRial:10})).kind,'ready')
 assert.equal(x.row().amount_rial,200000)
})
test('concurrent starts create exactly one provider instruction, repeated starts use stored link',async()=>{
 let release
 const x=setup({create:()=>new Promise(resolve=>{release=resolve})})
 const first=x.start(startArgs)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal((await x.start(startArgs)).kind,'processing')
 release({paymentCode,redirectUrl:'https://payping.ir/abc',gatewayAmountToman:20100})
 assert.equal((await first).kind,'ready');assert.equal((await x.start(startArgs)).kind,'ready');assert.equal(x.calls.create,1)
 x.expire();assert.equal((await x.start(startArgs)).kind,'not-available')
})
test('uncertain create blocks all duplicate payment instructions',async()=>{
 const x=setup({create:async()=>{throw Error('timeout')}})
 assert.equal((await x.start(startArgs)).kind,'review')
 assert.equal((await x.start(startArgs)).kind,'review')
 assert.equal(x.calls.create,1);assert.equal(x.row().state,'create_review')
})
test('forged key and mismatched payload never trigger provider verification',async()=>{
 const x=setup();await x.start(startArgs)
 assert.equal((await x.handleCallback({...x.callback(),returnKey:randomUUID()})).kind,'not-confirmed')
 assert.equal((await x.handleCallback(x.callback({amount:10}))).kind,'not-confirmed')
 assert.equal((await x.handleCallback(x.callback({clientRefId:randomUUID()}))).kind,'not-confirmed')
 assert.equal(x.calls.verify,0);assert.equal(x.row().state,'ready')
})
test('concurrent callbacks verify once; late settlement of an issued instruction remains detectable',async()=>{
 let release
 const x=setup({verify:()=>new Promise(resolve=>{release=resolve})})
 await x.start(startArgs);x.expire()
 const first=x.handleCallback(x.callback())
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal((await x.handleCallback(x.callback())).kind,'processing')
 release({kind:'verified',paymentRefId:61})
 assert.equal((await first).kind,'paid')
 assert.equal((await x.handleCallback(x.callback())).kind,'paid')
 assert.equal(x.calls.verify,1);assert.equal(x.row().payment_ref_id,61)
})
test('pending and 409 reconciliation never become paid or offer another payment',async()=>{
 const x=setup({verify:()=>({kind:'pending'})});await x.start(startArgs)
 assert.equal((await x.handleCallback(x.callback())).kind,'processing')
 assert.equal((await x.start(startArgs)).kind,'processing')
 assert.equal(x.row().payment_ref_id,null)
 const y=setup({verify:()=>({kind:'reconcile'})});await y.start(startArgs)
 assert.equal((await y.handleCallback(y.callback())).kind,'review');assert.equal(y.row().paid_at,null)
})

test('expired verification lease can recover; stale verifier cannot replace the winning receipt',async()=>{
 let release
 let attempts=0
 const x=setup({verify:()=>++attempts===1?new Promise(resolve=>{release=resolve}):{kind:'verified',paymentRefId:61}})
 await x.start(startArgs)
 const old=x.handleCallback(x.callback())
 await new Promise(resolve=>setImmediate(resolve))
 x.s.exec("UPDATE order_payment_attempts SET verify_deadline=datetime('now','-1 second')")
 assert.equal((await x.handleCallback(x.callback())).kind,'paid')
 release({kind:'verified',paymentRefId:61})
 assert.equal((await old).kind,'processing')
 assert.equal(x.row().state,'paid');assert.equal(x.row().payment_ref_id,61)
})
