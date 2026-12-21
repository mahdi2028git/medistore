import {requireCatalogAdmin} from '../../../utils/catalog-admin'
import {readCatalog} from '../../../utils/catalog-control'
import {MAX_PRODUCT_PHOTO_BYTES,digestPhoto,encodePhoto,photoPath,productPhotoId,readWebpSize} from '../../../utils/catalog-product-photo.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 const id=productPhotoId(getRouterParam(event,'id'))
 if(!id)throw createError({statusCode:404,message:'محصول یافت نشد.'})
 if(getRequestHeader(event,'content-type')!=='image/webp')throw createError({statusCode:415,message:'فرمت عکس معتبر نیست.'})
 const length=Number(getRequestHeader(event,'content-length'))
 if(!Number.isSafeInteger(length)||length<1||length>MAX_PRODUCT_PHOTO_BYTES)throw createError({statusCode:413,message:'حجم عکس آماده‌شده معتبر نیست.'})
 const db=getDB(event)
 const product=(await readCatalog(db)).find(p=>p.id===id&&p.kind==='gtin')
 if(!product)throw createError({statusCode:404,message:'محصول یافت نشد.'})
 const raw=await readRawBody(event,false)
 let size
 try{if(raw?.byteLength!==length)throw Error('length');size=readWebpSize(raw)}catch{throw createError({statusCode:422,message:'عکس سالم یا قابل نمایش نیست. دوباره آن را انتخاب کنید.'})}
 const version=await digestPhoto(raw)
 try{
  await db.prepare('INSERT INTO catalog_product_photos(product_id,version,bytes_b64,width,height,enabled) VALUES(?,?,?,?,?,1) ON CONFLICT(product_id) DO UPDATE SET version=excluded.version,bytes_b64=excluded.bytes_b64,width=excluded.width,height=excluded.height,enabled=1,updated_at=CURRENT_TIMESTAMP')
   .bind(id,version,encodePhoto(raw),size.width,size.height).run()
 }catch{throw createError({statusCode:503,message:'عکس ذخیره نشد. دوباره تلاش کنید.'})}
 return {photo_url:photoPath(id,version)}
})
