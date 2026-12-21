
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makePayPing, matchPayPingCallback, rialToWholeToman} from '../server/utils/payping-v3.mjs';
const paymentCode = 'cd66344c-df35-4bb3-9e03-20c4ad5f7c85';
const quote = {amountRial: 200000, clientRefId:'quote-61'};
const attempt = {...quote,paymentCode,gatewayAmountToman:20100};
const payer = {name:'Test User',identity:'test@example.com'};
const callback = (fields={})=>({status:'1',data:JSON.stringify({amount:20000,paymentCode,clientRefId:'quote-61',paymentRefId:6111,...fields})});
const createData = {amount:20000,paymentCode,url:'https://api.payping.ir/v3/pay/start/'+paymentCode,gatewayAmount:20100};
const verifyData = {amount:20000,code:paymentCode,paymentRefId:6111,clientRefId:'quote-61',gatewayAmount:20100};
function mocked(status, data){
 const requests = [];
 const transport = makePayPing({token:'TEST_TOKEN',returnUrl:'https://meditoos.ir/api/payments/payping/return',fetchImpl:async(url,params)=>{requests.push([url,params]);return {status,json:async()=>data};}});
 return {requests,transport};
}
test('exact rial conversion; partial toman and unsafe integer refused',()=>{
 assert.equal(rialToWholeToman(200000),20000);
 for (const n of [11,0,-10,Infinity,'10',Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>rialToWholeToman(n),RangeError);
});
test('create uses fixed bearer endpoint, server quote and whitelisted redirect',async()=>{
 const {requests,transport}=mocked(200,createData);
 const result=await transport.create(quote,payer);
 assert.equal(result.redirectUrl,createData.url);
 assert.equal(result.gatewayAmountToman,20100);
 const [url,params]=requests[0];
 assert.equal(url,'https://api.payping.ir/v3/pay');
 assert.equal(params.headers.authorization,'Bearer TEST_TOKEN');
 assert.equal(params.redirect,'error');
 assert.deepEqual(JSON.parse(params.body),{amount:20000,returnUrl:'https://meditoos.ir/api/payments/payping/return',clientRefId:'quote-61',payerIdentity:'test@example.com',payerName:'Test User'});
});
test('rejects create gateway mismatch and external redirect',async()=>{
 await assert.rejects(mocked(200,{...createData,amount:20100}).transport.create(quote,payer),{code:'CREATE_NOT_CONFIRMED'});
 await assert.rejects(mocked(200,{...createData,url:'https://payping.ir.example.com/'}).transport.create(quote,payer),{code:'INVALID_PROVIDER_URL'});
});
test('callback remains candidate only; altered amount, identity or code rejected',()=>{
 assert.deepEqual(matchPayPingCallback(callback(),attempt),{kind:'candidate',paymentRefId:6111});
 for(const x of [{amount:200000},{clientRefId:'other'},{paymentRefId:0},{paymentCode:'unknown'}]) assert.deepEqual(matchPayPingCallback(callback(x),attempt),{kind:'not-confirmed'});
 assert.deepEqual(matchPayPingCallback({...callback(),status:'0'},attempt),{kind:'not-confirmed'});
});
test('verify uses saved quote and exact authoritative amount, ref, code and instruction ID',async()=>{
 const {transport,requests}=mocked(200,verifyData);
 assert.deepEqual(await transport.verify(attempt,6111), {kind:'verified',paymentRefId:6111});
 assert.deepEqual(JSON.parse(requests[0][1].body),{paymentCode,paymentRefId:6111,amount:20000});
 for (const mismatch of [{amount:200000},{clientRefId:'other'},{code:'bad'},{paymentRefId:72},{gatewayAmount:20300}]) await assert.rejects(mocked(200,{...verifyData,...mismatch}).transport.verify(attempt,6111),{code:'VERIFY_MISMATCH'});
});
test('pending and duplicate responses never become paid',async()=>{
 for(const status of [202,502]) assert.deepEqual(await mocked(status,null).transport.verify(attempt,6111),{kind:'pending'});
 assert.deepEqual(await mocked(409,{metaData:{code:110}}).transport.verify(attempt,6111),{kind:'reconcile'});
 assert.deepEqual(await mocked(401,null).transport.verify(attempt,6111),{kind:'unconfirmed'});
});

