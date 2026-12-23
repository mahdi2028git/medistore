import {identity} from '../../utils/planning-team.js'
import {readSabaFormulas} from '../../utils/saba-formula-store.js'
import {normalizeFormulaSnapshot} from '../../../shared/saba-sepidar-report.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 const actor=await identity(event,method==='POST')
 if(actor?.admin||actor?.status!=='active'||!Number.isSafeInteger(actor?.user?.id))fail(403,'فقط مدیر برنامه‌ریزی صبا')
 const db=actor.db,who=actor.user.id
 if((await db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role!=='planning_manager')fail(403,'فقط مدیر برنامه‌ریزی صبا')
 const current=await readSabaFormulas(db)
 if(method==='GET')return {revision:current.revision,count:current.formulas.length}
 if(Number(getRequestHeader(event,'content-length')||0)>750000)fail(413,'فایل بیش از حد بزرگ است.')
 const body=await readBody(event);if(body?.revision!==current.revision)fail(409,'نسخه تغییر کرده؛ دوباره بارگیری کنید.')
 let formulas;try{formulas=normalizeFormulaSnapshot(body.formulas)}catch{fail(400,'فرمول‌ها معتبر نیستند.')}
 // Exact active goods check; never infer a SKU from its name.
 const {results}=await db.prepare('SELECT code FROM goods_master WHERE active=1').all(),codes=new Set(results.map(r=>String(r.code)))
 if(formulas.some(r=>!codes.has(r.productCode)||!codes.has(r.materialCode)))fail(400,'کد کالا یا ماده فعال در فهرست صبا یافت نشد؛ فهرست را تطبیق دهید.')
 const payload=JSON.stringify(formulas),gate="EXISTS(SELECT 1 FROM planning_team_members m JOIN planning_daily_roles r ON m.user_id=r.user_id WHERE m.user_id=? AND m.state='active' AND r.role='planning_manager')"
 const result=current.revision===0?await db.prepare('INSERT INTO saba_sepidar_formulas(id,payload,revision) SELECT 1,?,1 WHERE '+gate+' ON CONFLICT DO NOTHING').bind(payload,who).run():await db.prepare('UPDATE saba_sepidar_formulas SET payload=?,revision=revision+1 WHERE id=1 AND revision=? AND '+gate).bind(payload,current.revision,who).run()
 if(result.meta?.changes!==1)fail(409,'دسترسی یا نسخه تغییر کرده است.')
 return {revision:current.revision+1,count:formulas.length}
})
