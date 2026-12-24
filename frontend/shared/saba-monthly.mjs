import {digits,solar,monthDates} from './saba-survey.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
import {officialCalendarKnown} from './saba-period.mjs'
import {patientWear,combined,lost} from './saba-pack.mjs'
import {completeSetCount} from './saba-capacity.mjs'
export const count=n=>Number.isInteger(n)&&n>=0&&n<=1000000
const pos=n=>count(n)&&n>0
const word=x=>digits(x).trim().replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase()
const keys=x=>word(x).split(/[،,\s]+/).filter(Boolean)
export const monthStart=m=>solar(digits(m).trim().replace('-','/')+'/01')
export function observations(j){
 const a=j.actual.filter(r=>r.comparable===true&&solar(r.date)&&count(r.good)&&!j.logs.some(l=>l.date===r.date&&lost(l)>0)).sort((a,b)=>a.date.localeCompare(b.date))
 const total=a.reduce((n,r)=>n+r.good,0)
 return {count:a.length,from:a[0]?.date,to:a.at(-1)?.date,mean:a.length?Math.floor(total/a.length):null}
}
export function pipeline(j,work){
 const stages=j.flow||[]
 const unknown=reason=>({reason})
 if(!stages.length||!j.routeConfirmed||!pos(j.batch)||!pos(j.target))return unknown('دسته، هدف و تأیید مسیر لازم است.')
 if(j.branch)return unknown('مسیر شاخه‌ای است. زمان ادغام اجزا و نوبت منابع نیازمند بررسی است.')
 if(j.target%j.batch)return unknown('زمان دستهٔ ناقص مشخص نیست. اندازهٔ دسته را بازبینی کنید.')
 const times=[],used=new Set()
 let shared=false
 for(const [i,s] of stages.entries()){
  if(!word(s.name)||word(s.before)!==String(i))return unknown('پیش‌نیاز هر مرحله را بررسی کنید. محاسبه فقط برای مسیر خطی است.')
  if(/دکمه/.test(s.name)&&(s.name!==combined||!patientWear(j)))return unknown('دوخت و دکمه‌زنی فقط برای لباس راحتی بیمار کارگاه ۲ مجاز است.')
  if(!pos(s.people)||!count(s.machines)||!keys(s.team).length||(s.machines>0&&!keys(s.machine).length))return unknown('نفر، چرخ و شناسهٔ گروه منابع لازم است.')
  for(const k of [...keys(s.team).map(k=>'p:'+k),...(s.machines?keys(s.machine).map(k=>'m:'+k):[])]){
   if(used.has(k))shared=true
   used.add(k)
  }
  const time=pos(s.time)?s.time:s.time==null||s.time===''?pos(s.rate)&&pos(work)?Math.ceil(j.batch*work/s.rate):null:null
  if(!time)return unknown('دقیقه هر دسته یا نرخ معتبر در زمان مبنا لازم است.')
  times.push(time)
 }
 if(stages.some(s=>s.name===combined)&&stages.filter(s=>s.name===combined||s.name==='دوخت').length!==1)return unknown('دوخت و دکمه‌زنی را یک بار ثبت کنید.')
 const batches=j.target/j.batch,first=times.reduce((a,b)=>a+b,0),cycle=Math.max(...times)
 const serial=first*batches, bottleneck=stages[times.indexOf(cycle)].name
 const ready=n=>shared?n*first:first+(n-1)*cycle
 const total=ready(batches)
 const capacity=minutes=>minutes<first?0:shared?Math.floor(minutes/first)*j.batch:(1+Math.floor((minutes-first)/cycle))*j.batch
 return {batches,first,serial,total,shared,bottleneck,times,cycle,ready,capacity}
}
export function computeMonth(data){
 const dates=monthDates(data.start),work=data.minutes
 const calendar=dates.length&&officialCalendarKnown(data.start.slice(0,7).replace('/','-'))&&data.checked&&data.days.some(d=>!isPlanningHoliday(d))&&data.days.every(d=>dates.includes(d))&&pos(work)&&work<=1440&&count(data.power)&&data.power<=work
 const net=calendar?work-data.power:null
 const available=dates.filter(d=>!isPlanningHoliday(d)&&data.days.includes(d))
 let cursor=0,blocked=false
 const result=data.jobs.slice().sort((a,b)=>(solar(a.due)||'').localeCompare(solar(b.due)||'')).map(j=>{
  const sample=observations(j),baseline=sample.mean??(count(j.estimate)?j.estimate:null)
  const flow=pipeline(j,work)
  const kit=j.unit==='ست'?completeSetCount(j.parts):null
  const reason=!calendar?'تقویم و دقایق کار و برق را تکمیل کنید.':
   !dates.includes(solar(j.due))?'موعد باید در همین ماه باشد.':
   flow.reason||(!pos(j.present)||!count(j.active)?'نفر و چرخ فعال را مشخص کنید.':
   (flow.shared?Math.max(...j.flow.map(s=>s.people)):j.flow.reduce((n,s)=>n+s.people,0))>j.present||
   (flow.shared?Math.max(...j.flow.map(s=>s.machines)):j.flow.reduce((n,s)=>n+s.machines,0))>j.active?'تعداد نفر یا چرخ برای این چیدمان کافی نیست.':
   baseline==null?'روز مشابه یا برآورد تأییدشده لازم است.':
   j.unit==='ست'&&(!pos(j.packSize)||kit==null||j.target%j.packSize)?'اندازهٔ بسته، تعداد سازگار و تأمین اجزای ست لازم است.':
   j.material!=='کافی'&&!(j.material==='محدود'&&count(j.cap))?'تأمین مواد را مشخص کنید.':
   !j.cutsOK||!['کارگاه','فرمول پایه'].includes(j.cutSource)||!j.cuts?.length||j.cuts.some(c=>c.minutes==null)?'فرمول برش و زمان آن را بررسی کنید.':
   !j.flow.some(s=>s.name==='برش')||j.cuts.reduce((sum,c)=>sum+c.minutes,0)>flow.batches*flow.times[j.flow.findIndex(s=>s.name==='برش')]?'زمان ثبت‌شده برای برش کمتر از زمان موردنیاز فرمول است یا ایستگاه برش مشخص نشده.':
   j.materials?.some(m=>!count(m.total)||!count(m.free)||!word(m.unit)||!word(m.name)||m.free<m.total)?'مقدار یا کسری مواد را بررسی کنید.':'')
  const daily=reason?null:Math.floor(Math.min(flow.capacity(net),baseline,j.material==='محدود'?j.cap:Infinity,kit??Infinity)/j.batch)*j.batch
  const month=daily==null?null:daily*available.length
  const schedule=[]
  const waiting=blocked
  if(reason)blocked=true
  else if(!blocked&&daily>0){
   let remaining=j.target
   while(cursor<available.length&&remaining>0){
    const qty=Math.min(remaining,Math.floor(daily/j.batch)*j.batch)
    if(!qty)break
    schedule.push({date:available[cursor++],qty})
    remaining-=qty
   }
  }
  const byDue=reason||waiting?null:schedule.filter(d=>d.date<=solar(j.due)).reduce((n,d)=>n+d.qty,0)
  const delivered=byDue==null?null:j.unit==='ست'?Math.floor(byDue/j.packSize)*j.packSize:byDue
  return {j,sample,flow,kit,reason:reason||(waiting?'ابتدا دادهٔ مدل قبلی را کامل کنید.':''),daily,month,schedule,delivered,shortage:delivered==null?null:j.target-delivered}
 })
 return {dates,net,result}
}
