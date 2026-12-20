import test from 'node:test'
import assert from 'node:assert/strict'
import {canonicalItems,validRequestKey,orderRequestId,findExistingOrder} from '../server/utils/order-request.js'
const key='12345678-1234-4234-8234-123456789abc',items=[{product_id:8,quantity:3},{product_id:2,quantity:1}]
test('request keys are stable per user, and payload order does not matter',async()=>{
 assert.ok(validRequestKey(key));assert.equal(validRequestKey('bad'),false)
 assert.equal(await orderRequestId(1,key),await orderRequestId(1,key.toUpperCase()))
 assert.notEqual(await orderRequestId(1,key),await orderRequestId(2,key))
 assert.equal(canonicalItems(items),canonicalItems([...items].reverse()))
})
test('replay returns original result, or conflict if quantities changed',async()=>{
 let found=true;const db={prepare(sql){return {bind(){return {first:async()=>found?{id:'original',status:'pending'}:null,all:async()=>({results:[...items].reverse()})}}}}}
 assert.deepEqual(await findExistingOrder(db,'original',1,items),{id:'original',status:'pending',replayed:true})
 assert.deepEqual(await findExistingOrder(db,'original',1,[{product_id:8,quantity:4}]),{conflict:true})
 found=false;assert.equal(await findExistingOrder(db,'original',1,items),null)
})
