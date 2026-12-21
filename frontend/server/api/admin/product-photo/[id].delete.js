import {requireCatalogAdmin} from '../../../utils/catalog-admin'
import {productPhotoId} from '../../../utils/catalog-product-photo.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 const id=productPhotoId(getRouterParam(event,'id'))
 if(!id)throw createError({statusCode:404,message:'محصول یافت نشد.'})
 try{
  await getDB(event).prepare('UPDATE catalog_product_photos SET enabled=0,updated_at=CURRENT_TIMESTAMP WHERE product_id=?').bind(id).run()
 }catch{throw createError({statusCode:503,message:'حذف عکس از نمایش انجام نشد.'})}
 return {ok:true}
})
