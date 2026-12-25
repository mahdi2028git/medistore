import {authorizationUrl,challenge,cookie,cookieOptions,googleConfig,origin,privateHeaders} from '../../utils/customer-google.js'
import {currentUser} from '../../utils/db.js'
export default defineEventHandler(async event=>{
 privateHeaders(event)
 const config=googleConfig(event.context.cloudflare?.env)
 if(!config||getRequestURL(event).origin!==origin)return sendRedirect(event,'/login?google=unavailable',303)
 const signed=await currentUser(event)
 if(signed&&signed.role!=='customer')return sendRedirect(event,'/login?google=unavailable',303)
 const record=challenge(getQuery(event).next)
 setCookie(event,cookie,JSON.stringify(record),cookieOptions)
 return sendRedirect(event,authorizationUrl(config,record),302)
})
