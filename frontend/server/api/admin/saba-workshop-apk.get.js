import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {getDB} from '../../utils/db.js'
const maxBytes=262144
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'X-Content-Type-Options','nosniff')
 const scope=await requireSabaPlanningManager(event)
 if(scope.admin!==true)fail(403,'دانلود فقط برای مدیر سیستم مجاز است.')
 const db=getDB(event)
 const tables=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_workshop_apk_ready','saba_workshop_apk_parts')").all()
 if(tables.results.length!==2)fail(503,'نسخه برنامه هنوز آماده دانلود نیست.')
 const p=await db.prepare("SELECT sha,size,part_count FROM saba_workshop_apk_ready WHERE id=1").first()
 if(!p||!/^[a-f0-9]{64}$/.test(p.sha)||!Number.isInteger(p.size)||p.size<1||p.size>maxBytes||!Number.isInteger(p.part_count)||p.part_count<1||p.part_count>32)fail(503,'نسخه برنامه هنوز آماده دانلود نیست.')
 const {results}=await db.prepare("SELECT idx,data FROM saba_workshop_apk_parts WHERE sha=? ORDER BY idx").bind(p.sha).all()
 if(results.length!==p.part_count||results.some((r,i)=>r.idx!==i||typeof r.data!=='string'||r.data.length>24000))fail(503,'فایل برنامه کامل نیست؛ دوباره تلاش کنید.')
 const bytes=Buffer.concat(results.map(r=>Buffer.from(r.data,'base64')))
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
 if(bytes.length!==p.size||hash!==p.sha||bytes[0]!==80||bytes[1]!==75)fail(503,'فایل برنامه معتبر نیست.')
 setHeader(event,'Content-Type','application/vnd.android.package-archive');setHeader(event,'Content-Disposition','attachment; filename="saba-workshop.apk"')
 setHeader(event,'Content-Length',String(bytes.length))
 return bytes
})
