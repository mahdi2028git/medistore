import {readSabaFormulas} from '../../utils/saba-formula-store.js'
import {reconcileSimpleCut,formulaProductChoices,operatorRow} from '../../../shared/saba-sepidar-report.mjs'
import {identity} from '../../utils/planning-team.js'
import {stationAccess,stations,validateStationRow,normalizeStored,cutCheck,productKind} from '../../../shared/saba-cutting.mjs'
import {tehranToday,solar,isSabaHoliday} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST','PATCH'].includes(method))fail(405,'درخواست نامعتبر')
 const actor=await identity(event,method!=='GET')
 setHeader(event,'Cache-Control','private, no-store')
 if(!actor.user?.id)fail(403,'حساب فعال صبا لازم است.')
 const db=actor.db,who=actor.user.id
 const role=(await db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role
 const affiliation=(await db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation
 const access=stationAccess(actor,role,affiliation)
 if(!access.allowed.length)fail(403,'دسترسی به گزارش کارگاه مجاز نیست.')
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_cutting_daily (id TEXT NOT NULL,user_id INTEGER NOT NULL,day TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,id))').run()
 await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS saba_station_report_ref ON saba_cutting_daily(day,json_extract(payload,'$.workshop'),json_extract(payload,'$.station'),json_extract(payload,'$.recordType'),json_extract(payload,'$.reportReference')) WHERE json_extract(payload,'$.reportReference') IS NOT NULL`).run()
 const manager=role==='planning_manager'&&actor.status==='active'&&!actor.admin
 if(method==='PATCH'&&!manager)fail(403,'ویرایش گزارش فقط با مدیر برنامه‌ریزی صباست.')
 const today=tehranToday()
 if(method==='GET'){
  const q=getQuery(event)
  if(q.history==='1'){
   if(!manager)fail(403,'سوابق اصلاح فقط با مدیر برنامه‌ریزی صباست.')
   const owner=Number(q.ownerId),id=String(q.id||'')
   if(!Number.isSafeInteger(owner)||owner<1||!/^[a-f0-9-]{36}$/i.test(id))fail(400,'شناسه نامعتبر')
   await db.prepare('CREATE TABLE IF NOT EXISTS saba_station_review_audit (user_id INTEGER NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,editor_id INTEGER NOT NULL,edited_at TEXT NOT NULL,previous_payload TEXT NOT NULL,new_payload TEXT NOT NULL,PRIMARY KEY(user_id,id,revision))').run()
   const {results}=await db.prepare('SELECT revision,editor_id,edited_at,previous_payload,new_payload FROM saba_station_review_audit WHERE user_id=? AND id=? ORDER BY revision DESC LIMIT 100').bind(owner,id).all()
   return {history:results.map(x=>({revision:x.revision,editorId:x.editor_id,editedAt:x.edited_at,previous:normalizeStored(JSON.parse(x.previous_payload)),current:normalizeStored(JSON.parse(x.new_payload))}))}
  }
  const day=q.date?solar(q.date):today
  if(!day||day>today||(!manager&&day!==today))fail(400,'در فرم روزانه فقط تاریخ امروز مجاز است.')
  const filters=["day=?","json_extract(payload,'$.workshop') IN ("+access.allowed.map(()=>'?').join(',')+")"],values=[day,...access.allowed]
  if(!access.team){filters.push('user_id=?');values.push(who)}
  const {results}=await db.prepare('SELECT payload,user_id FROM saba_cutting_daily WHERE '+filters.join(' AND ')+' ORDER BY created_at,id LIMIT 501').bind(...values).all()
  const {results:goods}=await db.prepare('SELECT code,name,group_name FROM goods_master WHERE active=1 ORDER BY name,code').all()
  const {formulas}=await readSabaFormulas(db)
  return {formulaChoices:formulaProductChoices(formulas,access.allowed),date:day,team:access.team,canApprove:access.approve,canEdit:manager,stations:stations.filter(x=>access.allowed.includes(x.workshop)),catalog:goods.map(x=>({code:String(x.code),name:x.name,group:x.group_name,kind:productKind(String(x.code),x.group_name)})),rows:results.slice(0,500).map(x=>{const row=normalizeStored(JSON.parse(x.payload));return operatorRow({...row,revision:row.revision??1,...(manager?{ownerId:x.user_id}:{})},manager)}),truncated:results.length>500}
 }
 if(Number(getRequestHeader(event,'content-length')||0)>30000)fail(413,'درخواست بیش از حد بزرگ است.')
 const body=await readBody(event)
 let old=null,owner=null,revision=null,raw=body
 if(method==='PATCH'){
  owner=body?.ownerId;revision=body?.revision
  if(!Number.isSafeInteger(owner)||owner<1||!Number.isSafeInteger(revision)||revision<1||typeof body?.id!=='string'||!/^[a-f0-9-]{36}$/i.test(body.id))fail(400,'شناسه و نسخه گزارش معتبر نیست.')
  const saved=await db.prepare('SELECT payload FROM saba_cutting_daily WHERE user_id=? AND id=?').bind(owner,body.id).first()
  if(!saved)fail(404,'گزارش یافت نشد.')
  const prev=normalizeStored(JSON.parse(saved.payload))
  if((prev.revision??1)!==revision)fail(409,'این گزارش تغییر کرده؛ دوباره بارگیری کنید.')
  if(prev.recordType==='packing-approval')fail(409,'تأیید بسته‌بندی نهایی قابل ویرایش مستقیم نیست؛ اصلاح و تأیید مجدد لازم است.')
  if(prev.recordType==='packing-report'&&prev.reportReference){
   const linked=await db.prepare("SELECT id FROM saba_cutting_daily WHERE day=? AND json_extract(payload,'$.workshop')=? AND json_extract(payload,'$.station')=? AND json_extract(payload,'$.recordType')='packing-approval' AND json_extract(payload,'$.reportReference')=?").bind(prev.date,prev.workshop,prev.station,prev.reportReference).first()
   if(linked)fail(409,'این گزارش بسته‌بندی تأیید نهایی شده و قابل ویرایش مستقیم نیست.')
  }
  old={payload:saved.payload,row:prev}
  raw={...body,id:prev.id,reportReference:prev.reportReference||prev.id,recordType:prev.recordType}
 }
 const code=typeof raw?.productCode==='string'?raw.productCode.trim():''
 if(!/^[A-Za-z0-9_-]{1,32}$/.test(code))fail(400,'کالا را از فهرست کالاهای فعال صبا انتخاب کنید.')
 const product=await db.prepare('SELECT name,group_name FROM goods_master WHERE code=? AND active=1').bind(code).first()
 if(!product)fail(400,'کالا را از فهرست کالاهای فعال صبا انتخاب کنید.')
 const row=validateStationRow({...raw,productGroup:product.group_name},today,access)
 if(!row)fail(400,'ایستگاه، تاریخ، شناسه گزارش، کالا، واحد، اجزا و بسته‌بندی را بررسی کنید.')
 if(method==='POST'&&row.recordType==='handoff'&&stations.find(s=>s.code===row.station)?.cut&&![2,3].includes(row.cutBalanceVersion))fail(400,'فرم برش به‌روز شده است؛ صفحه را تازه کنید. مقدار نامعلوم را خالی بگذارید.')
 if(method==='POST'&&row.date!==today)fail(400,'گزارش جدید فقط برای امروز به وقت تهران ثبت می‌شود.')
 const holiday=isSabaHoliday(row.date)
 if(holiday&&raw.actualHolidayWork!==true)fail(400,'پنجشنبه و جمعه تعطیل‌اند؛ فقط کار استثنایی واقعاً انجام‌شده قابل ثبت است.')
 const reconciled=row.cutBalanceVersion===3?reconcileSimpleCut(row,(await readSabaFormulas(db)).formulas):{}
 if(row.cutBalanceVersion===3)Object.assign(row,reconciled)
 const material=row.materialCode?await db.prepare('SELECT name FROM goods_master WHERE code=? AND active=1').bind(row.materialCode).first():null
 if(!product||(row.materialCode&&!material))fail(400,'کالا را از فهرست کالاهای فعال صبا انتخاب کنید.')
 if(method==='POST'&&row.recordType!=='packing-approval'&&row.reportReference!==row.id.toLowerCase())fail(400,'شناسه گزارش به‌صورت خودکار ایجاد می‌شود.')
 if(row.recordType==='packing-approval'||row.recordType==='packing-report'){
  const otherType=row.recordType==='packing-approval'?'packing-report':'packing-approval'
  const other=await db.prepare("SELECT payload FROM saba_cutting_daily WHERE day=? AND json_extract(payload,'$.workshop')=? AND json_extract(payload,'$.station')=? AND json_extract(payload,'$.recordType')=? AND json_extract(payload,'$.reportReference')=?").bind(row.date,row.workshop,row.station,otherType,row.reportReference).first()
  if(row.recordType==='packing-approval'&&row.reportReference!==row.id.toLowerCase()&&!other)fail(400,'گزارش بسته‌بندی انتخاب‌شده پیدا نشد.')
  if(other){
   if(old)fail(409,'گزارش اصلاح‌شده نباید به تأیید نهایی دیگری متصل شود.')
   const prev=JSON.parse(other.payload)
   if(prev.productCode!==row.productCode||prev.unit!==row.unit||(prev.packedQuantity??prev.approvedCount)!==row.packedQuantity)fail(409,'مرجع بسته‌بندی با گزارش یا تأیید قبلی همخوان نیست؛ مقدار را بررسی کنید.')
  }
 }
 const payload=JSON.stringify({...row,...(holiday?{actualHolidayWork:true}:{}),productName:product.name,materialName:material?.name||null,...cutCheck(row),revision:old?revision+1:1})
 if(old){
  await db.prepare('CREATE TABLE IF NOT EXISTS saba_station_review_audit (user_id INTEGER NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,editor_id INTEGER NOT NULL,edited_at TEXT NOT NULL,previous_payload TEXT NOT NULL,new_payload TEXT NOT NULL,PRIMARY KEY(user_id,id,revision))').run()
  const gate=" EXISTS(SELECT 1 FROM planning_team_members m JOIN planning_daily_roles r ON r.user_id=m.user_id WHERE m.user_id=? AND m.state='active' AND r.role='planning_manager')"
  const prev=old.row
  // No manager edit after another concurrent approval of the original packaging reference.
  const unapproved=prev.recordType==='packing-report'&&prev.reportReference?" AND NOT EXISTS (SELECT 1 FROM saba_cutting_daily d WHERE d.day=? AND json_extract(d.payload,'$.workshop')=? AND json_extract(d.payload,'$.station')=? AND json_extract(d.payload,'$.recordType')='packing-approval' AND json_extract(d.payload,'$.reportReference')=?)":""
  const extra=unapproved?[prev.date,prev.workshop,prev.station,prev.reportReference]:[]
  const where="user_id=? AND id=? AND payload=? AND "+gate+unapproved
  const stamp=new Date().toISOString()
  const [audit,update]=await db.batch([
   db.prepare('INSERT INTO saba_station_review_audit(user_id,id,revision,editor_id,edited_at,previous_payload,new_payload) SELECT user_id,id,?,?,?,payload,? FROM saba_cutting_daily WHERE '+where).bind(revision+1,who,stamp,payload,owner,row.id,old.payload,who,...extra),
   db.prepare('UPDATE saba_cutting_daily SET day=?,payload=? WHERE '+where).bind(row.date,payload,owner,row.id,old.payload,who,...extra)
  ])
  if(audit.meta?.changes!==1||update.meta?.changes!==1)fail(409,'گزارش تغییر کرده یا تأیید شده است؛ دوباره بارگیری کنید.')
  return {ok:true,row:operatorRow(JSON.parse(payload),manager)}
 }
 const current=await db.prepare('SELECT payload FROM saba_cutting_daily WHERE id=? AND user_id=?').bind(row.id,who).first()
 if(current){if(current.payload===payload)return {ok:true,row:operatorRow(JSON.parse(payload),manager)};fail(409,'شناسهٔ گزارش قبلاً با دادهٔ دیگری ثبت شده است.')}
 const allowedSql=row.recordType==='packing-approval'?"(EXISTS (SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='planning_manager') OR (EXISTS (SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='workshop_lead') AND EXISTS (SELECT 1 FROM planning_daily_profiles WHERE user_id=? AND affiliation=?)))":"(EXISTS (SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='planning_manager') OR EXISTS (SELECT 1 FROM planning_daily_profiles WHERE user_id=? AND affiliation=?))"
 const args=row.recordType==='packing-approval'?[who,who,who,'workshop'+row.workshop]:[who,who,'workshop'+row.workshop]
 const packGuard=row.recordType==='packing-approval'||row.recordType==='packing-report'?" AND NOT EXISTS (SELECT 1 FROM saba_cutting_daily WHERE day=? AND json_extract(payload,'$.workshop')=? AND json_extract(payload,'$.station')=? AND json_extract(payload,'$.recordType')=? AND json_extract(payload,'$.reportReference')=? AND (json_extract(payload,'$.productCode')<>? OR json_extract(payload,'$.unit')<>? OR COALESCE(json_extract(payload,'$.packedQuantity'),json_extract(payload,'$.approvedCount'),-1)<>?))":""
 const guardArgs=packGuard?[row.date,row.workshop,row.station,row.recordType==='packing-approval'?'packing-report':'packing-approval',row.reportReference,row.productCode,row.unit,row.packedQuantity]:[]
 const result=await db.prepare("INSERT INTO saba_cutting_daily(id,user_id,day,payload,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM planning_team_members WHERE user_id=? AND state='active') AND "+allowedSql+packGuard+" ON CONFLICT DO NOTHING").bind(row.id,who,row.date,payload,new Date().toISOString(),who,...args,...guardArgs).run()
 if(result.meta?.changes!==1){const hit=await db.prepare('SELECT payload FROM saba_cutting_daily WHERE id=? AND user_id=?').bind(row.id,who).first();if(hit?.payload===payload)return {ok:true,row:operatorRow(JSON.parse(payload),manager)};fail(409,'این مرجع گزارش قبلاً ثبت شده یا دسترسی تغییر کرده است. ثبت سایت و فرم گوگل را دوباره تکرار نکنید.')}
 return {ok:true,row:operatorRow(JSON.parse(payload),manager)}
})
