import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {readCatalog} from '../../utils/catalog-control'
import {previewRegistrations} from '../../lib/meditoos-shared/registration-import.js'
export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event,true);const b=await readBody(event);if(!b||typeof b.source!=='string'||!b.source.trim()||b.source.length>180||!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>100)throw createError({statusCode:400,statusMessage:'فایل یا ردیف نامعتبر'});
 const db=getDB(event),current=(await readCatalog(db)).filter(p=>p.kind==='gtin');let preview;try{preview=previewRegistrations(b.rows,current)}catch{throw createError({statusCode:400,statusMessage:'اطلاعات نامعتبر'})}
 if(b.apply!==true)return {preview,applied:false};if(preview.some(p=>p.errors.length))throw createError({statusCode:400,statusMessage:'فایل دارای خطاست؛ هیچ ردیفی ذخیره نشد'});
 const statements=preview.map(p=>db.prepare("INSERT INTO catalog_registration_updates(id,name,gtin,irc_code,ir_code,status,source_file,source_sheet,source_row) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,gtin=excluded.gtin,irc_code=excluded.irc_code,ir_code=excluded.ir_code,status=excluded.status,source_file=excluded.source_file,source_sheet=excluded.source_sheet,source_row=excluded.source_row,updated_at=CURRENT_TIMESTAMP").bind(p.id,p.name,p.gtin,p.irc_code,p.ir_code,p.status,b.source,p.sheet,p.row));
 try{await db.batch(statements)}catch{throw createError({statusCode:503,statusMessage:'ذخیره انجام نشد؛ سهمیه یا اتصال پایگاه داده را بررسی کنید.'})}return {applied:true,count:preview.length}
})
