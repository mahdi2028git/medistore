import {readCatalog,publicCatalog} from '../../utils/catalog-control'
import {productPhotoId,photoVersion} from '../../utils/catalog-product-photo.js'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store')
 const id=productPhotoId(getRouterParam(event,'id'))
 const version=photoVersion(getQuery(event).v)
 const unavailable=()=>createError({statusCode:404,message:'عکس یافت نشد.'})
 if(!id||!version)throw unavailable()
 const db=getDB(event)
 try{
  const row=await db.prepare('SELECT bytes_b64 FROM catalog_product_photos WHERE enabled=1 AND product_id=? AND version=?').bind(id,version).first()
  if(!row||!publicCatalog(await readCatalog(db)).some(p=>p.id===id))throw unavailable()
  const raw=Uint8Array.from(atob(row.bytes_b64),c=>c.charCodeAt(0))
  return new Response(raw,{headers:{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=60'}})
 }catch{throw unavailable()}
})
