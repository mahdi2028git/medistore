// Detached PayPing service. HTTP routes and deployment are intentionally absent.
import {makePayPing,matchPayPingCallback} from './payping-v3.mjs'
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const idOk=x=>typeof x==='string'&&uuidPattern.test(x)
const origin='https://meditoos.ir'
const yes=r=>r.meta.changes===1
export const paymentAttemptEnabled=env=>env?.PAYPING_ENABLED==='true'

const reserveSql=`INSERT INTO order_payment_attempts(order_id,attempt_id,return_key,amount_rial,state)
 SELECT o.id,?,?,q.amount_rial,'creating' FROM orders o JOIN order_quotes q ON q.order_id=o.id
 WHERE o.id=? AND o.user_id=? AND o.status='approved' AND q.expires_at>CURRENT_TIMESTAMP
 ON CONFLICT(order_id) DO NOTHING`
const startReadSql=`SELECT a.*,CASE WHEN o.status='approved' AND q.expires_at>CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS active
 FROM order_payment_attempts a JOIN orders o ON o.id=a.order_id JOIN order_quotes q ON q.order_id=o.id
 WHERE a.order_id=? AND o.user_id=?`
const rowToAttempt=r=>({clientRefId:r.attempt_id,amountRial:r.amount_rial,paymentCode:r.payment_code,gatewayAmountToman:r.gateway_amount_toman})
const defaultProvider=(token,key)=>makePayPing({token,returnUrl:origin+'/api/payments/payping/return/'+key})

export function paymentAttemptService({db,env,provider=defaultProvider,newId=()=>crypto.randomUUID()}) {
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const run=(sql,...args)=>query(sql,...args).run()
 const first=(sql,...args)=>query(sql,...args).first()
 const owned=(orderId,ownerId)=>first(startReadSql,orderId,ownerId)
 const started=r=>{
  if(!r)return {kind:'not-available'}
  if(r.state==='paid')return {kind:'paid'}
  if(r.state==='ready'&&r.active===1)return {kind:'ready',redirectUrl:r.redirect_url,gatewayAmountToman:r.gateway_amount_toman}
  if(r.state==='creating'||r.state==='verifying'||r.state==='pending')return {kind:'processing'}
  if(r.state.endsWith('_review'))return {kind:'review'}
  return {kind:'not-available'}
 }
 return {
  // ownerId and payer identity must be derived from the session, never request JSON.
  // The only request value this service uses to locate an order is its ID.
  async start({orderId,ownerId,payer}){
   if(!paymentAttemptEnabled(env))return {kind:'disabled'}
   if(!idOk(orderId)||!Number.isSafeInteger(ownerId)||ownerId<1)return {kind:'not-available'}
   const attemptId=newId(),returnKey=newId()
   if(!idOk(attemptId)||!idOk(returnKey)||attemptId===returnKey)throw Error('INVALID_ATTEMPT_ID')
   if(!yes(await run(reserveSql,attemptId,returnKey,orderId,ownerId)))return started(await owned(orderId,ownerId))
   const row=await owned(orderId,ownerId)
   if(row?.state!=='creating'||row.active!==1||row.attempt_id!==attemptId) {
    await run("UPDATE order_payment_attempts SET state='create_review' WHERE attempt_id=? AND state='creating'",attemptId)
    return {kind:'not-available'}
   }
   try{
    const reply=await provider(env.PAYPING_TOKEN,returnKey).create(rowToAttempt(row),payer)
    if(!yes(await run(`UPDATE order_payment_attempts SET state='ready',payment_code=?,redirect_url=?,gateway_amount_toman=?
     WHERE attempt_id=? AND state='creating'`,reply.paymentCode,reply.redirectUrl,reply.gatewayAmountToman,attemptId)))return {kind:'review'}
    return started(await owned(orderId,ownerId))
   }catch{
    // Do not retry create: the provider may have accepted the instruction before a timeout.
    await run("UPDATE order_payment_attempts SET state='create_review' WHERE attempt_id=? AND state='creating'",attemptId)
    return {kind:'review'}
   }
  },
  // Browser return is cross-site POST, not an authenticated user route. An opaque
  // per-attempt URL plus provider-authoritative verify authenticates the binding.
  async callback({returnKey,form}){
   if(!paymentAttemptEnabled(env))return {kind:'disabled'}
   if(!idOk(returnKey))return {kind:'not-confirmed'}
   const row=await first('SELECT * FROM order_payment_attempts WHERE return_key=?',returnKey)
   if(!row?.payment_code||row.state==='create_review')return {kind:'not-confirmed'}
   const attempt={...rowToAttempt(row),paymentRefId:row.payment_ref_id}
   const candidate=matchPayPingCallback(form,attempt)
   if(candidate.kind!=='candidate')return {kind:'not-confirmed'}
   if(row.state==='paid')return {kind:'paid'}
   if(row.state==='verify_review')return {kind:'review'}
   const lease=newId()
   if(!idOk(lease))throw Error('INVALID_VERIFICATION_ID')
   if(!yes(await run(`UPDATE order_payment_attempts SET state='verifying',verify_lease=?,verify_deadline=datetime('now','+30 seconds')
    WHERE attempt_id=? AND (state IN ('ready','pending') OR (state='verifying' AND verify_deadline<=CURRENT_TIMESTAMP))`,lease,row.attempt_id)))return {kind:'processing'}
   const complete=(state,ref=null)=>run(`UPDATE order_payment_attempts SET state=?,payment_ref_id=?,
    paid_at=CASE WHEN ?='paid' THEN CURRENT_TIMESTAMP ELSE NULL END,verify_lease=NULL,verify_deadline=NULL
    WHERE attempt_id=? AND state='verifying' AND verify_lease=?`,state,ref,state,row.attempt_id,lease)
   try{
    const reply=await provider(env.PAYPING_TOKEN,returnKey).verify(attempt,candidate.paymentRefId)
    if(reply.kind==='verified'){
     if(reply.paymentRefId!==candidate.paymentRefId){await complete('verify_review');return {kind:'review'}}
     return yes(await complete('paid',reply.paymentRefId))?{kind:'paid'}:{kind:'processing'}
    }
    if(reply.kind==='reconcile'){await complete('verify_review');return {kind:'review'}}
    if(reply.kind==='pending'){await complete('pending');return {kind:'processing'}}
    // Definitely not verified: do not pin any untrusted callback reference.
    // Avoid returning a payment link after a candidate return has arrived.
    await complete('pending');return {kind:'not-confirmed'}
   }catch(err){
    if(err?.code==='PROVIDER_UNAVAILABLE'){await complete('pending');return {kind:'processing'}}
    await complete('verify_review');return {kind:'review'}
   }
  }
 }
}
