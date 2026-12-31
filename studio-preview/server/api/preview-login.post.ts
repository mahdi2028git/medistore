import { CMS_COOKIE,key,token,valid,studioPassword,previewUser } from '../utils/preview-auth'
import {useSession} from 'h3'
export default defineEventHandler(async event=>{
  setHeader(event,'Cache-Control','private, no-store')
  if(getHeader(event,'origin')!=='https://meditoos.ir'||!String(getHeader(event,'content-type')||'').startsWith('application/x-www-form-urlencoded'))throw createError({statusCode:403})
  if(Number(getHeader(event,'content-length')||0)>1024)throw createError({statusCode:413})
  const secret=key(event);if(!secret)throw createError({statusCode:503})
  const raw=await readRawBody(event)
  if(typeof raw!=='string'||raw.length>1024)throw createError({statusCode:400})
  const value=new URLSearchParams(raw).get('ticket')
  if(!valid(secret,'handoff',value,60))throw createError({statusCode:403})
  const nonce=value!.split('.')[1],db=event.context.cloudflare?.env?.CONTENT_DB
  if(!db)throw createError({statusCode:503})
  await db.prepare('CREATE TABLE IF NOT EXISTS cms_preview_handoffs (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL)').run()
  const now=Math.floor(Date.now()/1000)
  await db.prepare('DELETE FROM cms_preview_handoffs WHERE expires<=?').bind(now).run()
  const taken=await db.prepare('INSERT OR IGNORE INTO cms_preview_handoffs(nonce,expires) VALUES(?,?)').bind(nonce,now+60).run()
  if(taken.meta.changes!==1)throw createError({statusCode:403})
  // Owner permission was verified by the one-time handoff above. Studio's
  // internal routes also need the encrypted session used by its official module.
  const studio=await useSession(event,{name:'studio-session',password:studioPassword(secret),cookie:{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:1800}})
  // The fine-grained PAT is available only at runtime, never in the build.
  // The official Studio Git provider performs Git operations for the authenticated owner.
  const gitToken=event.context.cloudflare?.env?.NUXT_STUDIO_GIT_GITHUB_TOKEN
  if(typeof gitToken==='string'&&gitToken.startsWith('github_pat_')){
    const config=useRuntimeConfig(event)
    config.studio.auth.sessionSecret=studioPassword(secret)
    config.studio.git.githubToken=gitToken
    await setStudioUserSession(event,{name:'Meditoos Studio',email:'353093353+mahdi2028git@users.noreply.github.com',providerId:'cms-preview',avatar:''})
  }else{
    // No credential: keep the original preview-only behavior.
    await studio.update({user:previewUser})
  }
  setCookie(event,CMS_COOKIE,token(secret,'session',1800),{httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:1800})
  setCookie(event,'studio-session-check','true',{httpOnly:false,secure:true,sameSite:'strict',path:'/',maxAge:1800})
  return sendRedirect(event,'/?studio=1',303)
})
