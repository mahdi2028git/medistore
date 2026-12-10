import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog,validateProductProfile,customerProduct} from '../../utils/catalog-control'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true)
 let b;try{b=validateProductProfile(await readBody(event))}catch(e){throw createError({statusCode:400,statusMessage:e.message})}
 const db=getDB(event),p=(await readCatalog(db)).find(p=>p.id===b.id)
 if(!p)throw createError({statusCode:404,statusMessage:'محصول یافت نشد'})
 const next={...p.profile,...b.profile}
 try{await db.batch([
  db.prepare("INSERT INTO catalog_product_profiles(product_id,payload) VALUES(?,?) ON CONFLICT(product_id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP").bind(p.id,JSON.stringify(next)),
  db.prepare("INSERT INTO products(id,name,price_rial) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET price_rial=excluded.price_rial").bind(p.id,p.name,b.price_rial)
 ])}catch{throw createError({statusCode:503,statusMessage:'ذخیره مشخصات و قیمت انجام نشد'})}
 return {ok:true,id:p.id,profile:next,price_rial:b.price_rial,customer:customerProduct({...p,profile:next,price_rial:b.price_rial})}
})
