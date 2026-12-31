import {GoogleLoginError,accountForGoogle,cookie,cookieOptions,destination,exchange,googleConfig,identityFromToken,origin,pendingCookie,privateHeaders,validChallenge} from '../../utils/customer-google.js'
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
 const retry=reason=>sendRedirect(event,failure.replace('google=failed','google='+reason),303)
 if(!config||getRequestURL(event).origin!==origin)return retry('unavailable')
 if(!validChallenge(record,q.state))return retry('expired')
 if(q.error)return retry('denied')
 let stage='session'
 try{
  const signed=await currentUser(event)
  if(signed&&signed.role!=='customer')throw Error('Customer account required')
  stage='exchange'
  const token=await exchange(config,record,q.code)
  stage='identity'
  const identity=await identityFromToken(token,config.client,record.nonce)
  stage='account'
  const user=await accountForGoogle(getDB(event),identity)
  stage='session_create'
  await createSession(event,user)
  deleteCookie(event,pendingCookie,cookieOptions)
  return sendRedirect(event,postCustomerAuth(record.auto?undefined:destination(record.next)),303)
 }catch(error){
  // Only fixed diagnostic labels; never log an email, token, code or provider response.
  if(error instanceof GoogleLoginError&&['verify_google_email','email_method','link_required'].includes(error.reason)){
   if(error.email){
    // Display-only prefill. It never authorizes a session; OTP or the old account credential is still required.
    setCookie(event,pendingCookie,JSON.stringify({email:error.email,reason:error.reason,expires:Date.now()+600000}),cookieOptions)
    if(error.reason!=='link_required')return sendRedirect(event,'/email-access?mode=google&next='+destination(record.next),303)
   }
   return retry(error.reason)
  }
  console.warn('customer-google: '+stage+'_failed')
  return sendRedirect(event,failure,303)
 }
})
