import {identity} from '../../utils/planning-team.js'
import {cutAccess,validateCutRow,cutCheck} from '../../../shared/saba-cutting.mjs'
import {tehranToday,solar} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 const actor=await identity(event,method==='POST')
 setHeader(event,'Cache-Control','private, no-store')
 if(!actor.user?.id)fail(403,'حساب فعال صبا لازم است.')
 const db=actor.db,who=actor.user.id
 const role=(await db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role
 const affiliation=(await db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation
 const access=cutAccess(actor,role,affiliation)
 if(!access.read||(method==='POST'&&!access.write))fail(403,'دسترسی به گزارش برش کارگاه یک مجاز نیست.')
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_cutting_daily (id TEXT NOT NULL,user_id INTEGER NOT NULL,day TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,id))').run()
 const today=tehranToday()
 if(method==='GET'){
  const q=getQuery(event),day=q.date?solar(q.date):today
  if(!day||day>today)fail(400,'تاریخ معتبر نیست.')
  const p=access.team?db.prepare("SELECT d.payload,d.created_at FROM saba_cutting_daily d WHERE d.day=? ORDER BY d.created_at,d.id LIMIT 501").bind(day):db.prepare("SELECT d.payload,d.created_at FROM saba_cutting_daily d WHERE d.day=? AND d.user_id=? ORDER BY d.created_at,d.id LIMIT 501").bind(day,who)
  const {results}=await p.all()
  const {results:goods}=await db.prepare('SELECT code,name FROM goods_master WHERE active=1 ORDER BY name,code').all()
  return {date:day,team:access.team,catalog:goods.map(x=>({code:String(x.code),name:x.name})),rows:results.slice(0,500).map(x=>JSON.parse(x.payload)),truncated:results.length>500}
 }
 if(Number(getRequestHeader(event,'content-length')||0)>30000)fail(413,'درخواست بیش از حد بزرگ است.')
 const body=await readBody(event),row=validateCutRow(body,today)
 if(!row)fail(400,'تاریخ، شناسه کالا، مقدار، تعداد قد و طاقه‌ها را بررسی کنید.')
 const product=await db.prepare('SELECT name FROM goods_master WHERE code=? AND active=1').bind(row.productCode).first()
 const material=row.materialCode?await db.prepare('SELECT name FROM goods_master WHERE code=? AND active=1').bind(row.materialCode).first():null
 if(!product||(row.materialCode&&!material))fail(400,'کالا را از فهرست کالاهای فعال صبا انتخاب کنید.')
 const payload=JSON.stringify({...row,productName:product.name,materialName:material?.name||null,...cutCheck(row)})
 const current=await db.prepare('SELECT payload FROM saba_cutting_daily WHERE id=? AND user_id=?').bind(row.id,who).first()
 if(current){if(current.payload===payload)return {ok:true,row:JSON.parse(payload)};fail(409,'شناسهٔ گزارش قبلاً با دادهٔ دیگری ثبت شده است.')}
 const result=await db.prepare("INSERT INTO saba_cutting_daily(id,user_id,day,payload,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM planning_team_members WHERE user_id=? AND state='active') AND (EXISTS (SELECT 1 FROM planning_daily_profiles WHERE user_id=? AND affiliation='workshop1') OR EXISTS (SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='planning_manager')) ON CONFLICT DO NOTHING").bind(row.id,who,row.date,payload,new Date().toISOString(),who,who,who).run()
 if(result.meta?.changes!==1){const hit=await db.prepare('SELECT payload FROM saba_cutting_daily WHERE id=? AND user_id=?').bind(row.id,who).first();if(hit?.payload===payload)return {ok:true,row:JSON.parse(payload)};fail(409,'گزارش ثبت نشد؛ دسترسی و شناسه را بررسی کنید.')}
 return {ok:true,row:JSON.parse(payload)}
})
