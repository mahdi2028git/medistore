import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeOrderQuote} from '../server/utils/order-quote.js'

const id='79e2f1e7-2e96-48de-944a-509d37404f23'
test('quote only accepts exact integral rials compatible with PayPing whole tomans',()=>{
 assert.deepEqual(normalizeOrderQuote({id,amountRial:10010,validDays:3}),{id,amountRial:10010,validDays:3})
 for(const amountRial of [0,-10,5,11,101.2,'10000',null,Infinity,1000000000010])assert.equal(normalizeOrderQuote({id,amountRial,validDays:3}),null)
})
test('quote validity and order ID are bounded',()=>{
 for(const validDays of [0,31,2.5,'3',null])assert.equal(normalizeOrderQuote({id,amountRial:10000,validDays}),null)
 assert.equal(normalizeOrderQuote({id:'invalid',amountRial:10000,validDays:3}),null)
})
