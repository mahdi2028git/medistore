import {production,lost,sewingIssue,combined,patientWear} from './saba-pack.mjs'
import {solar,digits,duration} from './saba-survey.mjs'

export const shops=['1','2']
export const dayKey=(shop,day)=>shops.includes(shop)&&solar(day)?shop+'|'+solar(day):null
const text=v=>typeof v==='string'&&!!v.trim()
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000
export const sku=j=>JSON.stringify([digits(j.code).trim().toLowerCase(),digits(j.variant).trim().toLowerCase()])
export const dayState=(form,shop,day)=>form.daily?.[dayKey(shop,day)]
export function openDay(form,shop,day){
 const id=dayKey(shop,day)
 if(!id)return null
 form.daily??={}
 form.daily[id]??={shop,date:solar(day),final:false,holiday:false,rows:[],logs:[]}
 return form.daily[id]
}
export function addProduct(record,job){
 if(!record||record.final||record.shop!==job.shop||!text(job.code)||!text(job.name)||!['ست','عدد'].includes(job.unit))return
 if(!record.rows.some(r=>r.key===sku(job)))record.rows.push({key:sku(job),code:job.code,...(job.unit==='ست'&&job.packSize?{packSize:job.packSize}:{}),name:job.name,variant:job.variant,unit:job.unit})
}
export function dayProblem(record){
 if(!record||!dayKey(record.shop,record.date))return 'تاریخ معتبر شمسی وارد کنید.'
 if(record.holiday)return record.rows.length||record.logs.length?'روز تعطیل نمی‌تواند ردیف کار داشته باشد.':''
 if(!record.rows.length)return 'حداقل یک کالا انتخاب کنید.'
 if(new Set(record.rows.map(r=>r.key)).size!==record.rows.length)return 'کالا تکراری است.'
 for(const row of record.rows){
  if(production(row).issue)return production(row).issue
  if(row.comparable&&record.logs.some(l=>l.key===row.key&&lost(l)>0))return 'روز دارای اتلاف برق را مشابه علامت نزنید.'
  if(!count(row.good)||[row.waste,row.rework].some(n=>n!=null&&n!==''&&!count(n)))return 'سالم روز و تعدادهای ثبت‌شده باید عدد صحیح نامنفی باشند.'
 }
 const groups=new Map()
 for(const log of record.logs){
  if(log.handoff!=null&&log.handoff!==''&&(!count(log.handoff)||!['قطعه','عدد','ست'].includes(log.handoffUnit)))return 'تعداد و واحد تحویل بین ایستگاه‌ها را بررسی کنید.'
  if([log.peopleCount,log.machineCount].some(n=>n!=null&&n!==''&&!count(n)))return 'تعداد نفر و چرخ باید عدد صحیح نامنفی باشد.'
  if(log.stage===combined&&!patientWear({...record.rows.find(r=>r.key===log.key),shop:record.shop}))return 'مرحلهٔ ترکیبی فقط برای لباس راحتی بیمار کارگاه ۲ است.'
  const group=log.key+'|'+({'۱':'صبح','۲':'عصر','۳':'شب'}[log.shift]||log.shift)
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(log.stage)
  if(!record.rows.some(r=>r.key===log.key)||!text(log.shift)||!text(log.stage)||!text(log.cause))return 'کالا، نوبت، مرحله و عامل توقف را تکمیل کنید.'
  if(!count(log.stop)||log.stop>1440||(log.cause==='بدون توقف'&&log.stop!==0))return 'توقف واقعی به دقیقه لازم است. برای نبود توقف صفر ثبت کنید.'
  if(lost(log)!=null&&(!count(lost(log))||lost(log)>1440||(log.cause!=='برق'&&log.stop+lost(log)>1440)))return 'دقایق اتلاف برق یا مجموع توقف نامعتبر است.'
  if(log.cause==='برق'&&(!log.kind||!log.impact||!duration(log.off,log.on)||log.stop>duration(log.off,log.on)))return 'ساعت قطع و وصل، نوع قطعی و توقف مؤثر را بررسی کنید.'
 }
 for(const names of groups.values()){
  const issue=sewingIssue(record.shop,names)
  if(issue)return issue
 }
 return ''
}
export function finalizeDay(record,{legacy=false}={}){
 const problem=dayProblem(record)
 if(!problem){
  if(!legacy)for(const log of record.logs)if(log.cause!=='برق'&&(log.powerLost==null||log.powerLost===''))log.powerLost=0
  record.final=true
 }
 return problem
}
// Only finalized days enter the estimate. Older local files are migrated once.
export function migrateDays(data){
 if(data.daily)return data
 data.daily={}
 for(const j of data.jobs){
  for(const a of j.actual){
   const d=openDay(data,j.shop,a.date)
   if(!d)throw Error()
   addProduct(d,j)
   const row=d.rows.find(r=>r.key===sku(j))
   if(!row||Object.hasOwn(row,'good'))throw Error()
   Object.assign(row,a,{date:d.date})
  }
  for(const l of j.logs){
   const d=openDay(data,j.shop,l.date)
   if(!d)throw Error()
   addProduct(d,j)
   d.logs.push({...l,key:sku(j),date:d.date})
  }
  j.actual=[];j.logs=[]
 }
 for(const record of Object.values(data.daily))finalizeDay(record,{legacy:true})
 return data
}
export function withDays(form){
 const completed=Object.values(form.daily??{}).filter(r=>r.final&&!r.holiday)
 const jobs=form.jobs.map(j=>{
  const actual=[],logs=[]
  for(const d of completed){
   if(d.shop!==j.shop)continue
   const row=d.rows.find(r=>r.key===sku(j)&&r.unit===j.unit)
   if(!row)continue
   actual.push({...row,date:d.date})
   for(const l of d.logs)if(l.key===row.key)logs.push({...l,date:d.date})
  }
  return {...j,actual,logs}
 })
 return {...form,jobs}
}
