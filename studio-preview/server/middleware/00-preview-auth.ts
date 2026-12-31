import { CMS_COOKIE,key,valid,studioPassword } from '../utils/preview-auth'
import {useSession} from 'h3'
export default defineEventHandler(async event=>{
  const path=getRequestURL(event).pathname
  setHeader(event,'X-Robots-Tag','noindex, nofollow')
  setHeader(event,'Cache-Control','private, no-store')
  setHeader(event,'Referrer-Policy','no-referrer')
  // Only the generated dump of the intentionally public synthetic sample may prerender.
  // All Studio sessions and editing routes still require the owner handoff.
  if(path==='/__nuxt_content/pages/sql_dump.txt'&&['GET','HEAD'].includes(getMethod(event)))return
  if(path==='/api/preview-login'&&getMethod(event)==='POST')return
  const secret=key(event)
  const allowed=secret&&valid(secret,'session',getCookie(event,CMS_COOKIE),1800)
  if(!allowed){
    if(path.startsWith('/__nuxt_')||path.startsWith('/api/'))throw createError({statusCode:403})
    return sendRedirect(event,'https://meditoos.ir/dashboard/cms',302)
  }
  // Configure the official Studio session verifier only after authenticating
  // the separate preview cookie. No repository token or publishing scope is granted.
  const config=useRuntimeConfig(event)
  if(!config.studio?.auth)throw createError({statusCode:503})
  config.studio.auth.sessionSecret=studioPassword(secret!)
  if(path==='/__nuxt_studio/auth/session'){
    if(getMethod(event)==='DELETE'){
      const studio=await useSession(event,{name:'studio-session',password:studioPassword(secret!),cookie:{secure:true,httpOnly:true,sameSite:'strict',path:'/'}})
      await studio.clear()
      deleteCookie(event,CMS_COOKIE,{path:'/',secure:true})
      deleteCookie(event,'studio-session-check',{path:'/',secure:true})
      return {loggedOut:true}
    }
    if(getMethod(event)==='GET')return // Official Nuxt Studio handler verifies the encrypted session.
    throw createError({statusCode:405})
  }
  if(path.startsWith('/__nuxt_studio/auth/')||path==='/admin')return sendRedirect(event,'/?studio=1',302)
})
