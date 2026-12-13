import { getMethod,getRequestHeader,getRequestURL,getRouterParam,getQuery,readBody,createError,setHeader } from 'h3'
import {getDB,currentUser} from '../../utils/db'
import {currentImedAdmin} from '../../utils/imed-integration'

const stages = new Set(['cut','fold','straight','zig','tape','elastic','assembly','qc','pack'])
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
const isWorkshop=w=>w===1||w===2
const positive=v=>Number.isSafeInteger(v)&&v>0
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null
const dayNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const productKey=v=>v.replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').toLowerCase()
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const action=getRouterParam(event,'action'),method=getMethod(event),url=getRequestURL(event)
 if(method!=='GET'&&method!=='POST')fail(405,'روش درخواست نامعتبر است.')
 if(method==='POST'&&getRequestHeader(event,'origin')!==url.origin)fail(403,'مبدأ درخواست نامعتبر است.')
 const owner=await currentImedAdmin(event)
 const account=owner?null:await currentUser(event)
 if(!owner&&!account)fail(401,'ابتدا وارد حساب شوید.')
 const db=getDB(event)
 const membership=account?await db.prepare('SELECT workshop,role,status FROM saba_members WHERE user_id=?').bind(account.id).first():null
 const manager=membership?.status==='active'&&membership.role==='manager'
 const staff=membership?.status==='active'&&membership.role==='staff'
 const scope=w=>{if(!isWorkshop(w)||(!owner&&(!manager||membership.workshop!==w)))fail(403,'دسترسی به این کارگاه مجاز نیست.')}
 if(method==='GET'&&action==='state'){
   const q=getQuery(event),w=owner?Number(q.workshop||1):membership?.workshop
   if(owner||manager){
     scope(w)
     const [d,m,t]=await Promise.all([
       db.prepare('SELECT * FROM saba_team_daily WHERE workshop=? ORDER BY day DESC,stage LIMIT 1200').bind(w).all(),
       owner?db.prepare('SELECT m.*,u.name,u.email FROM saba_members m JOIN users u ON u.id=m.user_id ORDER BY m.status,m.workshop,u.name LIMIT 1000').all():db.prepare("SELECT m.user_id,m.workshop,m.role,m.status,u.name FROM saba_members m JOIN users u ON u.id=m.user_id WHERE m.workshop=? AND m.status='active' ORDER BY u.name LIMIT 1000").bind(w).all(),
       db.prepare('SELECT t.*,u.name FROM saba_work_tasks t JOIN users u ON u.id=t.user_id WHERE t.workshop=? ORDER BY t.day DESC LIMIT 1000').bind(w).all()
     ])
     return {role:owner?'owner':'manager',workshop:w,records:d.results.map(r=>({...r,outputs:JSON.parse(r.outputs)})),members:m.results,tasks:t.results}
   }
   if(staff){
     const t=await db.prepare('SELECT id,day,stage,product,qty,note FROM saba_work_tasks WHERE user_id=? AND workshop=? ORDER BY day DESC LIMIT 180').bind(account.id,membership.workshop).all()
     return {role:'staff',workshop:membership.workshop,tasks:t.results}
   }
   return {role:membership?.status||'unregistered',workshop:membership?.workshop||null}
 }
 if(method!=='POST')fail(404,'مسیر نامعتبر است.')
 if(Number(getRequestHeader(event,'content-length')||0)>64000)fail(413,'حجم درخواست زیاد است.')
 const b=await readBody(event)||{}
 if(action==='request'){
   if(owner||!account||membership)fail(409,'درخواست عضویت قبلاً ثبت شده است.')
   if(!isWorkshop(b.workshop))fail(400,'کارگاه را انتخاب کنید.')
   await db.prepare("INSERT INTO saba_members(user_id,workshop,role,status) VALUES(?,?,'staff','pending') ON CONFLICT(user_id) DO NOTHING").bind(account.id,b.workshop).run()
   return {ok:true}
 }
 if(action==='approve'){
   if(!owner)fail(403,'فقط ادمین اصلی مجاز است.')
   if(!positive(b.user_id)||!isWorkshop(b.workshop)||!['staff','manager'].includes(b.role)||!['active','disabled'].includes(b.status))fail(400,'عضویت نامعتبر است.')
   const r=await db.prepare("UPDATE saba_members SET workshop=?,role=?,status=?,updated_at=datetime('now') WHERE user_id=?").bind(b.workshop,b.role,b.status,b.user_id).run()
   if(!r.meta.changes)fail(404,'عضویت یافت نشد.')
   return {ok:true}
 }
 scope(b.workshop)
 if(action==='daily'){
   if(!validDay(b.day)||b.day>dayNow()||!stages.has(b.stage)||!Number.isInteger(b.heads)||b.heads<0||b.heads>1000||!['normal','blocked'].includes(b.status)||!Array.isArray(b.outputs)||!b.outputs.length||b.outputs.length>100||!Number.isSafeInteger(b.revision)||b.revision<0)fail(400,'اطلاعات عملکرد نامعتبر است.')
   const note=clean(b.note||'',500),seen=new Set(),outputs=[]
   if(note===null)fail(400,'توضیحات طولانی است.')
   for(const item of b.outputs){
     const product=clean(item?.product,160),qty=item?.qty
     if(!product||seen.has(productKey(product))||!Number.isSafeInteger(qty)||qty<0||qty>100000000||(b.heads===0&&qty!==0))fail(400,'کالا یا تعداد نامعتبر یا تکراری است.')
     seen.add(productKey(product));outputs.push({product,qty})
   }
   if(b.heads===0&&b.status==='normal')fail(400,'بخش بدون نیرو باید ناقص ثبت شود.')
   const vals=[b.heads,b.status,JSON.stringify(outputs),note]
   let r
   if(b.revision===0)r=await db.prepare('INSERT INTO saba_team_daily(workshop,day,stage,heads,status,outputs,note) VALUES(?,?,?,?,?,?,?) ON CONFLICT(workshop,day,stage) DO NOTHING').bind(b.workshop,b.day,b.stage,...vals).run()
   else r=await db.prepare("UPDATE saba_team_daily SET heads=?,status=?,outputs=?,note=?,revision=revision+1,updated_at=datetime('now') WHERE workshop=? AND day=? AND stage=? AND revision=?").bind(...vals,b.workshop,b.day,b.stage,b.revision).run()
   if(!r.meta.changes)fail(409,'اطلاعات هم‌زمان تغییر کرده؛ دوباره بارگذاری کنید.')
   return {ok:true}
 }
 if(action==='task'){
   const product=clean(b.product,160),note=clean(b.note||'',500)
   if(!positive(b.user_id)||!validDay(b.day)||!stages.has(b.stage)||!product||!positive(b.qty)||b.qty>100000000||note===null)fail(400,'وظیفه نامعتبر است.')
   const r=await db.prepare("INSERT INTO saba_work_tasks(id,workshop,user_id,day,stage,product,qty,note) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM saba_members WHERE user_id=? AND workshop=? AND role='staff' AND status='active')").bind(crypto.randomUUID(),b.workshop,b.user_id,b.day,b.stage,product,b.qty,note,b.user_id,b.workshop).run()
   if(!r.meta.changes)fail(403,'پرسنل فعال این کارگاه یافت نشد.')
   return {ok:true}
 }
 fail(404,'مسیر نامعتبر است.')
})
