import {identity} from '../../utils/planning-team.js'
import {mayReviewSaba} from '../../../shared/saba-production-review.mjs'
import {validateFlowSnapshot,assertRetainedDrafts,movementKey} from '../../../shared/saba-flow-review.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'روش نامعتبر')
 const actor=await identity(event,method==='POST'),who=actor.user?.id
 const role=who?(await actor.db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role:null
 if(!mayReviewSaba(actor,role))fail(403,'حساب فعال مدیر برنامه‌ریزی صبا لازم است.')
 const db=actor.db
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_flow_review (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL)').run()
 const prior=await db.prepare('SELECT payload,revision,updated_at FROM saba_flow_review WHERE id=1').first()
 if(method==='GET')return {snapshot:prior?JSON.parse(prior.payload):null,revision:prior?.revision??0,updated:prior?.updated_at??null,today:tehranToday()}
 if(Number(getRequestHeader(event,'content-length')||0)>750000)fail(413,'فایل بیش از حد بزرگ است.')
 const body=await readBody(event)
 let snap
 try{snap=validateFlowSnapshot(body?.snapshot);assertRetainedDrafts(prior?JSON.parse(prior.payload):null,snap)}catch(err){fail(400,err.message||'ساختار داده نامعتبر است.')}
 if(snap.asOf>tehranToday()||prior&&JSON.parse(prior.payload).asOf>snap.asOf)fail(400,'تاریخ مبنا خارج از محدوده است.')
 const revision=body?.revision,payload=JSON.stringify(snap)
 if(!Number.isSafeInteger(revision)||revision<0||revision>999999999)fail(400,'نسخه نامعتبر')
 if(new TextEncoder().encode(payload).length>750000)fail(413,'فایل بیش از حد بزرگ است.')
 if(revision!==(prior?.revision??0))fail(409,'نسخه تغییر کرده؛ دوباره بارگیری کنید.')
 // Validate every SKU against the live active Saba catalog; never use storefront stock.
 // Preserve already imported references even when the old product becomes inactive.
 const previous=prior?JSON.parse(prior.payload):null
 const retained=new Set(previous?.movements.map(movementKey)||[])
 const {results:goods}=await db.prepare('SELECT code,name FROM goods_master WHERE active=1 ORDER BY code').all()
 const active=new Map(goods.map(r=>[String(r.code),r.name]))
 if(snap.movements.some(r=>!active.has(r.sku)&&!retained.has(movementKey(r)))||[...snap.observations,...snap.stock].some(r=>!active.has(r.sku))||snap.patterns.some(r=>!active.has(r.productCode)||r.materialCode&&!active.has(r.materialCode)))fail(400,'یکی از کدهای کالا در فهرست فعال صبا نیست.')
 // Check active manager once more at mutation time; all writes are isolated to the review snapshot.
 const gate="EXISTS(SELECT 1 FROM planning_team_members m JOIN planning_daily_roles r ON r.user_id=m.user_id WHERE m.user_id=? AND m.state='active' AND r.role='planning_manager')"
 const stamp=new Date().toISOString()
 const result=revision===0?await db.prepare('INSERT INTO saba_flow_review(id,payload,revision,updated_at) SELECT 1,?,1,? WHERE '+gate+' ON CONFLICT DO NOTHING').bind(payload,stamp,who).run():await db.prepare('UPDATE saba_flow_review SET payload=?,revision=revision+1,updated_at=? WHERE id=1 AND revision=? AND '+gate).bind(payload,stamp,revision,who).run()
 if(result.meta?.changes!==1)fail(409,'نسخه یا دسترسی تغییر کرده؛ دوباره بارگیری کنید.')
 return {snapshot:snap,revision:revision+1,updated:stamp,today:tehranToday()}
})
