import {accountForGoogle,cookie,cookieOptions,destination,exchange,googleConfig,identityFromToken,origin,privateHeaders,validChallenge} from '../../utils/customer-google.js'
import {createSession,currentUser,getDB} from '../../utils/db.js'
import {postCustomerAuth} from '../../../shared/customer-landing.mjs'
export default defineEventHandler(async event=>{
 privateHeaders(event)
 const config=googleConfig(event.context.cloudflare?.env)
 let record
 try{record=JSON.parse(getCookie(event,cookie)||'null')}catch{}
 deleteCookie(event,cookie,cookieOptions)
 const q=getQuery(event)
 const failure=record?.next==='production-register'?'/panel-login?google=failed':'/login?google=failed'
 if(!config||getRequestURL(event).origin!==origin||!validChallenge(record,q.state)||q.error)return sendRedirect(event,failure,303)
 try{
  const signed=await currentUser(event)
  if(signed&&signed.role!=='customer')throw Error('Customer account required')
  const token=await exchange(config,record,q.code)
  const identity=await identityFromToken(token,config.client,record.nonce)
  const user=await accountForGoogle(getDB(event),identity)
  await createSession(event,user)
  return sendRedirect(event,postCustomerAuth(record.auto?undefined:destination(record.next)),303)
 }catch{return sendRedirect(event,failure,303)}
})
