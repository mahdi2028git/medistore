import { CMS_COOKIE,key,valid } from '../utils/preview-auth'
export default defineEventHandler(event=>{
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
  // Preview-only adapter: a valid owner handoff activates the raw Studio
  // client as an explicitly non-publishing local demo identity (no Git token).
  if(path==='/__nuxt_studio/auth/session'){
    if(getMethod(event)==='DELETE'){
      deleteCookie(event,CMS_COOKIE,{path:'/',secure:true})
      deleteCookie(event,'studio-session-check',{path:'/',secure:true})
      return {loggedOut:true}
    }
    if(getMethod(event)==='GET')return {user:{name:'مدیر اصلی (آزمایشی)',email:'preview@meditoos.invalid',provider:'github',providerId:'cms-preview',avatar:'',accessToken:''}}
    throw createError({statusCode:405})
  }
  if(path.startsWith('/__nuxt_studio/auth/')||path==='/admin')return sendRedirect(event,'/',302)
})
