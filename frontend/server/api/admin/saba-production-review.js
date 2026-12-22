import {identity} from '../../utils/planning-team.js'
import {mayReviewSaba,validateProductionSnapshot} from '../../../shared/saba-production-review.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 const method=getMethod(event)
 if(!['GET','POST'].includes(method))fail(405,'روش نامعتبر')
 const actor=await identity(event,method==='POST')
 const role=actor.user?.id?(await actor.db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(actor.user.id).first())?.role:null
 if(!mayReviewSaba(actor,role))fail(403,'حساب فعال مدیر برنامه‌ریزی صبا لازم است.')
 const db=actor.db
 setHeader(event,'Cache-Control','private, no-store')
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_production_review (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL)').run()
 if(method==='GET'){
  const v=await db.prepare('SELECT payload,revision,updated_at FROM saba_production_review WHERE id=1').first()
  return {snapshot:v?JSON.parse(v.payload):null,revision:v?.revision??0,updated:v?.updated_at??null}
 }
 const length=Number(getRequestHeader(event,'content-length')||0)
 if(length>750000)fail(413,'فایل بیش از حد بزرگ است.')
 const body=await readBody(event)
 let snap;try{snap=validateProductionSnapshot(body?.snapshot)}catch{fail(400,'ساختار داده، شناسه‌ها یا ردیف‌ها نامعتبر است.')}
 const revision=body?.revision,payload=JSON.stringify(snap)
 if(!Number.isSafeInteger(revision)||revision<0||revision>=1000000000)fail(400,'نسخه نامعتبر')
 if(new TextEncoder().encode(payload).length>750000)fail(413,'فایل بیش از حد بزرگ است.')
 const prior=await db.prepare('SELECT payload,revision FROM saba_production_review WHERE id=1').first()
 if(prior?.revision!==revision&&!(revision===0&&!prior))fail(409,'نسخه تغییر کرده؛ دوباره بارگیری کنید.')
 if(prior&&JSON.parse(prior.payload).asOf>snap.asOf)fail(409,'تاریخ فایل جدید از گزارش ذخیره‌شده قدیمی‌تر است.')
 const stamp=new Date().toISOString()
 const result=revision===0?await db.prepare('INSERT INTO saba_production_review(id,payload,revision,updated_at) VALUES(1,?,1,?) ON CONFLICT DO NOTHING').bind(payload,stamp).run():await db.prepare('UPDATE saba_production_review SET payload=?,revision=revision+1,updated_at=? WHERE id=1 AND revision=?').bind(payload,stamp,revision).run()
 if(result.meta?.changes!==1)fail(409,'نسخه تغییر کرده؛ دوباره بارگیری کنید.')
 return {snapshot:snap,revision:revision+1,updated:stamp}
})
