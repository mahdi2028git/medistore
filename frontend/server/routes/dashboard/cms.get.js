import {randomBytes,createHmac} from 'node:crypto'
import {currentImedAdmin} from '../../utils/imed-integration'
export default defineEventHandler(async event=>{
  setHeader(event,'Cache-Control','private, no-store');setHeader(event,'X-Robots-Tag','noindex, nofollow');setHeader(event,'Referrer-Policy','strict-origin')
  if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard?mode=owner',302)
  const secret=event.context.cloudflare?.env?.CMS_PREVIEW_SECRET
  if(typeof secret!=='string'||!/^[a-f0-9]{64}$/.test(secret))throw createError({statusCode:503,statusMessage:'CMS preview is not configured'})
  const exp=Math.floor(Date.now()/1000)+60, nonce=randomBytes(16).toString('hex')
  const sig=createHmac('sha256',secret).update(['handoff',exp,nonce,'cms.meditoos.ir'].join(':')).digest('hex')
  const value=[exp,nonce,sig].join('.'),scriptNonce=randomBytes(16).toString('base64')
  setHeader(event,'Content-Type','text/html; charset=utf-8')
  setHeader(event,'Content-Security-Policy',"default-src 'none'; form-action https://cms.meditoos.ir; script-src 'nonce-"+scriptNonce+"'; base-uri 'none'; frame-ancestors 'none'")
  return '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>CMS | مدیتوس</title><form method="post" action="https://cms.meditoos.ir/api/preview-login"><input type="hidden" name="ticket" value="'+value+'"><button type="submit">ورود به Nuxt Studio</button></form><script nonce="'+scriptNonce+'">document.forms[0].submit()</script></html>'
})
