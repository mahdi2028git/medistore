import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {normalizeOrderQuote, insertQuoteSql} from '../server/utils/order-quote.js'

const id='79e2f1e7-2e96-48de-944a-509d37404f23'
test('quote only accepts exact integral rials compatible with PayPing whole tomans',()=>{
 assert.deepEqual(normalizeOrderQuote({id,amountRial:10010,validDays:3}),{id,amountRial:10010,validDays:3})
 for(const amountRial of [0,-10,5,11,101.2,'10000',null,Infinity,1000000000010])assert.equal(normalizeOrderQuote({id,amountRial,validDays:3}),null)
})
test('quote validity and order ID are bounded',()=>{
 for(const validDays of [0,31,2.5,'3',null])assert.equal(normalizeOrderQuote({id,amountRial:10000,validDays}),null)
 assert.equal(normalizeOrderQuote({id:'invalid',amountRial:10000,validDays:3}),null)
})

test('quotes only attach to approved orders, cannot be overwritten, and only reach the order owner',()=>{
 const db=new DatabaseSync(':memory:')
 try{
  db.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
  db.exec("INSERT INTO users (id,name,email,password_hash,salt) VALUES (1,'Demo 1','one@example.invalid','test','test'),(2,'Demo 2','two@example.invalid','test','test'); INSERT INTO orders (id,user_id,status) VALUES ('a',1,'approved'),('p',1,'pending'),('c',1,'cancelled'),('x',2,'approved');")
  const add=db.prepare(insertQuoteSql)
  assert.equal(add.run(100,3,'p').changes,0)
  assert.equal(add.run(100,3,'c').changes,0)
  assert.equal(add.run(100,3,'a').changes,1)
  assert.equal(add.run(110,3,'a').changes,0)
  assert.equal(add.run(200,3,'x').changes,1)
  const source=readFileSync(new URL('../server/api/orders.get.js',import.meta.url),'utf8')
  const query=source.match(/db.prepare\('(SELECT o.id.+?LIMIT 100)'\)/)[1].replace(/\\'/g,"'")
  const rows=db.prepare(query).all(1)
  assert.deepEqual(rows.map(x=>x.id).sort(),['a','c','p'])
  assert.equal(rows.find(x=>x.id==='a').quote_amount_rial,100)
  assert.equal(rows.find(x=>x.id==='a').quote_active,1)
  db.exec("UPDATE order_quotes SET expires_at='2000-01-01 00:00:00' WHERE order_id='a'")
  assert.equal(db.prepare(query).all(1).find(x=>x.id==='a').quote_active,0)
 }finally{db.close()}
})
