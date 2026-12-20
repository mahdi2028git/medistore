import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {normalizeCapacity,monthOK,workshopOK} from '../../lib/meditoos-shared/saba-capacity.mjs'
const error=(statusCode,message)=>createError({statusCode,message})
export default defineEventHandler(async event=>{
 const method=getMethod(event)
 if(method!=='GET'&&method!=='POST')throw error(405,'روش نامعتبر')
 await requireCatalogAdmin(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw error(503,'ذخیره‌سازی در دسترس نیست')
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_capacity_monthly (workshop TEXT NOT NULL, month TEXT NOT NULL, product TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(workshop,month,product))').run()
 if(method==='GET'){
  const {workshop,month,product}=getQuery(event)
  if(!workshopOK(workshop)||!monthOK(month))throw error(400,'ماه یا کارگاه نامعتبر')
  if(product===undefined){
   const {results}=await db.prepare('SELECT product FROM saba_capacity_monthly WHERE workshop=? AND month=? ORDER BY product LIMIT 500').bind(workshop,month).all()
   return {products:results.map(r=>r.product)}
  }
  if(typeof product!=='string'||product.length>100)throw error(400,'نام کالا نامعتبر')
  const hit=await db.prepare('SELECT payload,revision FROM saba_capacity_monthly WHERE workshop=? AND month=? AND product=?').bind(workshop,month,product).first()
  return {row:hit?JSON.parse(hit.payload):null,revision:hit?.revision??0}
 }
 const body=await readBody(event)
 const row=normalizeCapacity(body?.row), rev=body?.revision
 if(!row||!Number.isSafeInteger(rev)||rev<0||rev>=1000000000)throw error(400,'ورودی فرم نامعتبر است؛ زمان، تعداد و ردیف‌های تکراری را بررسی کنید.')
 const data=JSON.stringify(row)
 const result=rev===0?
  await db.prepare('INSERT INTO saba_capacity_monthly(workshop,month,product,payload,revision) VALUES(?,?,?,?,1) ON CONFLICT DO NOTHING').bind(row.workshop,row.month,row.product,data).run():
  await db.prepare('UPDATE saba_capacity_monthly SET payload=?,revision=revision+1 WHERE workshop=? AND month=? AND product=? AND revision=?').bind(data,row.workshop,row.month,row.product,rev).run()
 if(result.meta?.changes!==1)throw error(409,'نسخهٔ جدیدتری ذخیره شده است؛ گزارش را دوباره باز کنید.')
 return {row,revision:rev+1}
})
