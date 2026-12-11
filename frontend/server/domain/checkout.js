// Pure domain layer; no framework/runtime imports and no persistence writes.
// Specification + State Machine + Factory + Builder. Public API and SQL order
// stay exactly as the existing Nuxt checkout endpoint expects.
export const OrderStateMachine=Object.freeze({
 initial(){return 'pending'},
 canTransition(current,next){
  if(current===next)return true;
  const allowed={
   pending:['processing','cancelled'],
   processing:['shipped','cancelled'],
   shipped:['completed'],
   completed:[],
   cancelled:[]
  };
  return Array.isArray(allowed[current])&&allowed[current].includes(next);
 }
});
export const CheckoutSpecification=Object.freeze({
 validItems(items){
  return Array.isArray(items)&&items.length>=1&&items.length<=50&&
   !items.some(x=>!x||!Number.isInteger(x.product_id)||
    !Number.isInteger(x.quantity)||x.quantity<1||x.quantity>1000)&&
   new Set(items.map(x=>x.product_id)).size===items.length;
 },
 allOrderable(items,catalog){return items.every(x=>catalog.has(x.product_id));}
});
export const OrderFactory=Object.freeze({
 pending(id){return {id,status:OrderStateMachine.initial()};}
});
export const OrderSqlBuilder=Object.freeze({
 createStatements(db,order,userId,items,catalog){
  const statements=[db.prepare("INSERT INTO orders(id,user_id,status) VALUES(?,?,'pending')").bind(order.id,userId)];
  for(const item of items){
   const product=catalog.get(item.product_id);
   statements.push(
    db.prepare('INSERT INTO products(id,name,price_rial) VALUES(?,?,NULL) ON CONFLICT(id) DO NOTHING').bind(product.id,product.name),
    db.prepare('INSERT INTO order_items(order_id,product_id,quantity) VALUES(?,?,?)').bind(order.id,product.id,item.quantity)
   );
  }
  return statements;
 }
});
