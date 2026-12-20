// An order key is scoped to the authenticated user. Never store customer data here.
export const canonicalItems=items=>JSON.stringify(items.map(x=>[x.product_id,x.quantity]).sort((a,b)=>a[0]-b[0]))
export const validRequestKey=k=>typeof k==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(k)
export async function orderRequestId(userId,key){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['meditoos-order-v1',String(userId),key.toLowerCase()])))
 const hex=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-5'+hex.slice(13,16)+'-8'+hex.slice(17,20)+'-'+hex.slice(20,32)
}
export async function findExistingOrder(db,id,userId,items){
 const existing=await db.prepare('SELECT id,status FROM orders WHERE id=? AND user_id=?').bind(id,userId).first()
 if(!existing)return null
 const rows=await db.prepare('SELECT product_id,quantity FROM order_items WHERE order_id=?').bind(id).all()
 if(canonicalItems(rows.results)!==canonicalItems(items))return {conflict:true}
 return {id:existing.id,status:existing.status,replayed:true}
}
