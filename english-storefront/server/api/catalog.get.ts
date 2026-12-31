import { translateCatalog } from '../utils/english-catalog.mjs'
export default defineEventHandler(async event=>{
 const service=event.context.cloudflare?.env?.STOREFRONT
 try {
  const response = service
   ? await service.fetch(new Request('https://meditoos.ir/api/products',{headers:{accept:'application/json'}}))
   : await fetch('https://meditoos.ir/api/products',{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('Public catalog unavailable')
  const result=translateCatalog(await response.json())
  setHeader(event,'Cache-Control','public, max-age=30')
  return result
 } catch {
  setHeader(event,'Cache-Control','no-store')
  throw createError({statusCode:503,statusMessage:'The product catalogue is temporarily unavailable'})
 }
})