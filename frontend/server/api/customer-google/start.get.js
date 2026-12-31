import {authorizationUrl,challenge,cookie,cookieOptions,pendingCookie,googleConfig,origin,privateHeaders} from '../../utils/customer-google.js'
import {currentUser} from '../../utils/db.js'
export default defineEventHandler(async event=>{
 privateHeaders(event)
 const next=getQuery(event).next
 const failure=next==='production-register'?'/panel-login?google=unavailable':'/login?google=unavailable'
 const config=googleConfig(event.context.cloudflare?.env)
 if(!config||getRequestURL(event).origin!==origin)return sendRedirect(event,failure,303)
 const signed=await currentUser(event)
 if(signed&&signed.role!=='customer')return sendRedirect(event,failure,303)
 deleteCookie(event,pendingCookie,cookieOptions)
 const record=challenge(next)
 setCookie(event,cookie,JSON.stringify(record),cookieOptions)
 return sendRedirect(event,authorizationUrl(config,record),302)
})
