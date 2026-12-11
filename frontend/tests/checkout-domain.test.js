import test from 'node:test';
import assert from 'node:assert/strict';
import {CheckoutSpecification,OrderFactory,OrderStateMachine,OrderSqlBuilder} from '../server/domain/checkout.js';

test('unchanged checkout item constraints including duplicates and quantity cap',()=>{
 const valid=[{product_id:1,quantity:1},{product_id:2,quantity:1000}];
 assert.equal(CheckoutSpecification.validItems(valid),true);
 for(const bad of [null,[],new Array(51).fill(valid[0]),
   [{product_id:1,quantity:1001}],[{product_id:1,quantity:0}],
   [{product_id:1,quantity:1},{product_id:1,quantity:2}],
   [{product_id:1.5,quantity:1}], [{product_id:1,quantity:1.2}]]){
  assert.equal(CheckoutSpecification.validItems(bad),false);
 }
});
test('pending order factory preserves API output and state transitions',()=>{
 const order=OrderFactory.pending('test-uuid');
 assert.deepEqual(order,{id:'test-uuid',status:'pending'});
 assert.equal(OrderStateMachine.canTransition('pending','processing'),true);
 assert.equal(OrderStateMachine.canTransition('pending','shipped'),false);
 assert.equal(OrderStateMachine.canTransition('completed','pending'),false);
});
test('SQL builder preserves original statement count, order and parameters',()=>{
 const statements=[],db={
  prepare(sql){return {bind(...args){const result={sql,args};statements.push(result);return result}}}
 };
 const order=OrderFactory.pending('abc'),catalog=new Map([
  [1,{id:1,name:'گان'}],[2,{id:2,name:'شان'}]]);
 const result=OrderSqlBuilder.createStatements(db,order,99,[
  {product_id:1,quantity:2},{product_id:2,quantity:5}],catalog);
 assert.equal(result.length,5);
 assert.equal(result[0].sql,"INSERT INTO orders(id,user_id,status) VALUES(?,?,'pending')");
 assert.deepEqual(result[0].args,['abc',99]);
 assert.deepEqual(result[1].args,[1,'گان']);
 assert.deepEqual(result[2].args,['abc',1,2]);
 assert.deepEqual(result[3].args,[2,'شان']);
 assert.deepEqual(result[4].args,['abc',2,5]);
});
test('only orderable product IDs pass the checkout specification',()=>{
 const catalog=new Map([[1,{id:1}]]);
 assert.equal(CheckoutSpecification.allOrderable([{product_id:1,quantity:1}],catalog),true);
 assert.equal(CheckoutSpecification.allOrderable([{product_id:2,quantity:1}],catalog),false);
});
