import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto'
export const CMS_COOKIE = '__Host-meditoos-cms'
const sign = (secret:string, kind:string, expires:number, nonce:string) => createHmac('sha256',secret).update([kind,expires,nonce,'cms.meditoos.ir'].join(':')).digest('hex')
export function key(event:any) {
  const value=event.context.cloudflare?.env?.CMS_PREVIEW_SECRET
  return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)?value:null
}
export function token(secret:string,kind:string,ttl:number) {
  const expires=Math.floor(Date.now()/1000)+ttl, nonce=randomBytes(16).toString('hex')
  return [expires,nonce,sign(secret,kind,expires,nonce)].join('.')
}
export function valid(secret:string,kind:string,value:unknown,ttl:number) {
  if(typeof value!=='string')return false
  const parts=value.split('.'),[exp,nonce,mac]=parts,now=Math.floor(Date.now()/1000),expires=Number(exp)
  if(parts.length!==3||!/^\d{10}$/.test(exp)||!Number.isSafeInteger(expires)||expires<=now||expires>now+ttl||!(/^[a-f0-9]{32}$/.test(nonce))||!(/^[a-f0-9]{64}$/.test(mac)))return false
  return timingSafeEqual(Buffer.from(mac),Buffer.from(sign(secret,kind,expires,nonce)))
}

// Distinct domain-separated signing key for Studio's own encrypted H3 session.
export function studioPassword(secret:string){return createHmac('sha256',secret).update('nuxt-studio-session-v1').digest('hex')}
export const previewUser={name:'Main administrator (preview)',email:'preview@meditoos.invalid',provider:'github',providerId:'cms-preview',avatar:'',accessToken:''}
