import {lost,sewingIssue,patientWear,combined} from './saba-pack.mjs'
import {monthDays,isSabaClosedDay} from './saba-period.mjs'
import {completeSetCount} from './saba-capacity.mjs'

export const digits=x=>String(x??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)&15)
// Strict canonical label used by target Excel and proforma matching only.
export const normalizeTargetLabel=v=>digits(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
const key=x=>digits(x).normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase()
const list=x=>key(x).split(/[,،\s]+/).filter(Boolean)
const valid=(x,max=1000000)=>Number.isInteger(x)&&x>=0&&x<=max
const unique=xs=>new Set(xs).size===xs.length
export function duration(start,end){
 const time=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)?60*Number(x.slice(0,2))+Number(x.slice(3)):null
 const a=time(start),b=time(end)
 return a===null||b===null||a===b?null:(b-a+1440)%1440
}
export function tehranToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'}).formatToParts(now)
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('/')
}
const pad=n=>String(n).padStart(2,'0')
export function solar(x){
 const parts=digits(x).trim().match(/^(14\d{2})[/-](\d{1,2})[/-](\d{1,2})$/)
 if(!parts)return null
 const [,y,m,d]=parts
 return +d>0&&+d<=monthDays(y+'-'+pad(m))?y+'/'+pad(m)+'/'+pad(d):null
}
export function isSabaHoliday(value){
 const d=solar(value)
 return !!d&&isSabaClosedDay(d.slice(0,7).replace('/','-'),Number(d.slice(-2)))
}
export function weekDates(start){
 const date=solar(start)
 if(!date)return []
 let [y,m,d]=date.split('/').map(Number)
 return Array.from({length:7},()=>{
  const day=y+'/'+pad(m)+'/'+pad(d)
  if(++d>monthDays(y+'-'+pad(m))){d=1;if(++m>12){m=1;y++}}
  return day
 })
}
export function monthDates(start){
 const date=solar(start)
 if(!date)return []
 return Array.from({length:monthDays(date.slice(0,7).replace('/','-'))},(_,i)=>date.slice(0,8)+pad(i+1))
}
export function surveyPlan(data){
 const month=monthDates(data.start),dates=weekDates(data.start)
 const fail=reason=>({reason,rows:[]})
 if(!dates.length)return fail('تاریخ آغاز هفته را به شمسی وارد کنید.')
 const ledger=new Map(),models=new Set(),rows=[]
 for(const r of data.resources){
  const id=key(r.id), span=duration(r.start,r.end)
  if(!id||list(id).length!==1||ledger.has(id)||!span||!valid(r.rest,span)||!valid(r.absence,span-r.rest)||
   !['نفر','ماشین'].includes(r.type)||!key(r.skill)||!['فعال','رزرو','خارج از کار'].includes(r.status))
   return fail('کد یکتا، نوع، وضعیت، مهارت، ساعت، استراحت و غیبت روزانهٔ هر منبع لازم است.')
  ledger.set(id,{...r,capacity:r.status==='فعال'?span-r.rest-r.absence:0,used:new Map()})
 }
 for(const j of data.jobs){
  const name='کارگاه '+j.shop+' · '+(j.name||'مدل')
  const id=JSON.stringify([j.shop,key(j.code),key(j.variant)])
  const bad=reason=>fail(name+' · '+reason)
  if(!['1','2'].includes(j.shop)||!key(j.name)||!key(j.code)||models.has(id)||!['عدد','ست'].includes(j.unit))
   return bad('کارگاه، کد و نام یکتا با تنوع مدل و واحد را مشخص کنید.')
  models.add(id)
  const calendar=j.days.filter(d=>!isSabaHoliday(d))
  if(!calendar.length||!unique(j.days)||j.days.some(d=>!month.includes(d)&&!dates.includes(d))||!j.calendarOK)
   return bad('روزهای کاری ماه را بدون تکرار وارد و تعطیلی و غیبت را تأیید کنید.')
  if(!j.steps.length||!j.routeOK)return bad('مسیر کامل مراحل را تأیید کنید.')
  if(j.steps.some(s=>s.name?.trim()===combined)&&!patientWear(j))return bad('مرحلهٔ ترکیبی فقط برای لباس راحتی بیمار کارگاه ۲ مجاز است.')
  const sewing=sewingIssue(j.shop,j.steps.map(s=>s.name))
  if(sewing)return bad(sewing)
  const limits=[],power=[],tips=new Set(),losses=[],factors=[]
  for(const s of j.steps){
   const people=list(s.people),machines=key(s.machines)==='دستی'?[]:list(s.machines)
   if(!key(s.name)||!people.length||!key(s.machines)||!valid(s.time,1440)||!valid(s.other,s.time)||
      !valid(s.rate)||!valid(s.base,1440)||!s.base||!unique([...people,...machines]))
    return bad('نفر، ماشین یا دستی، زمان رزرو، توقف غیربرقی و نرخ هر مرحله را کامل کنید.')
   for(const code of [...people,...machines]){
    const r=ledger.get(code)
    if(!r||r.type!==(people.includes(code)?'نفر':'ماشین'))return bad('کد منبع نامعتبر است · '+code)
    for(const day of calendar){
     const used=(r.used.get(day)??0)+s.time
     if(used>r.capacity)return bad('تداخل ظرفیت '+code+' در روز '+day+'؛ نوبت‌ها را جدا کنید یا تخصیص را کاهش دهید.')
     r.used.set(day,used)
    }
   }
   const net=s.time-s.other
   limits.push({name:s.name,value:s.rate*net/s.base})
   power.push(valid(s.power,net)?s.rate*(net-s.power)/s.base:null)
   if(s.other)losses.push(s.name+' · '+s.other+' دقیقه توقف غیربرقی')
   if(s.power>0)losses.push(s.name+' · '+s.power+' دقیقه افت کار در سناریوی برق')
   if(s.power>0)tips.add('عملیات برقی '+s.name+' را به ساعت وصل منتقل و کار دستی را برای زمان قطعی آماده کنید.')
  }
  if(j.material==='محدود'&&valid(j.cap)){
   limits.push({name:'مواد',value:j.cap})
   tips.add('پیش از شروع شیفت، کسری '+(j.materialName||'مواد')+' را کنترل کنید.')
  }else if(j.material!=='کافی')return bad('وضعیت مواد و سقف روزانه را روشن کنید.')
  if(j.unit==='ست'){
   const cap=completeSetCount(j.parts)
   if(cap===null||j.parts.some(p=>!key(p.name))||!unique(j.parts.map(p=>key(p.name))))return bad('نام یکتا، تعداد لازم و موجودی سالم روزانهٔ هر جزء ست را وارد کنید.')
   const part=j.parts.find(p=>Math.floor(p.good/p.perSet)===cap)
   limits.push({name:'جزء ست · '+part.name,value:cap})
  }
  const sample=j.actual.filter(a=>a.comparable&&!j.logs.some(l=>l.date===a.date&&lost(l)>0))
  if(j.actual.some(a=>!solar(a.date)||!valid(a.good))||!unique(j.actual.map(a=>solar(a.date))))return bad('برای هر تاریخ فقط یک خروجی سالم نهایی ثبت کنید.')
  const observed=sample.map(a=>a.good)
  if(!observed.length&&!valid(j.estimate))return bad('خروجی روز مشابه یا برآورد سرپرست لازم است.')
  const empirical=observed.length?observed.reduce((a,b)=>a+b,0)/observed.length:j.estimate
  const bottleneck=limits.reduce((a,b)=>a.value<=b.value?a:b)
  const physical=Math.floor(bottleneck.value)
  const daily=Math.min(physical,Math.floor(empirical))
  const week=calendar.filter(d=>dates.includes(d)).length, workdays=calendar.filter(d=>month.includes(d)).length
  const pack=n=>({daily:n,weekly:n*week,monthly:n*workdays})
  const withPower=power.includes(null)?null:pack(Math.min(daily,Math.floor(Math.min(...power))))
  if(/دوخت|چرخ|زیگزاگ/.test(bottleneck.name))tips.add('برای '+bottleneck.name+' نیروی چندمهارته را از مرحلهٔ آزاد جابه‌جا کنید یا نوبت ماشین را تغییر دهید. زمان قبلی را آزاد و دوباره محاسبه کنید.')
  if(j.actual.some(a=>a.waste>0||a.rework>0)||j.logs.some(a=>a.waste>0||a.rework>0))
   tips.add('ورودی پارچه و اولین قطعه را پیش از ادامهٔ سری کنترل کنید. علت ضایعات و دوباره‌کاری را جدا ثبت کنید.')
  for(const l of j.logs){
   if(!solar(l.date)||!key(l.shift)||!key(l.stage))return bad('تاریخ شمسی، شیفت و مرحلهٔ ردیف ثبت را تکمیل کنید.')
   if(l.cause!=='برق'&&lost(l)>0)tips.add('هنگام اتلاف برق، کنترل دستی و بسته‌بندی را نوبت‌بندی کنید.')
   if(l.cause==='برق'){
    const span=duration(l.off,l.on)
    if(l.stop!=null&&l.stop!==''&&(!valid(l.stop,1440)||(span!==null&&l.stop>span)))return bad('توقف واقعی برق نباید بیشتر از مدت قطعی باشد.')
    if(l.stop>0)tips.add('برای زمان قطعی '+(l.stage||'مرحله')+'، بسته‌بندی یا کنترل دستی را از قبل نوبت‌بندی کنید.')
   }
   if(l.cause==='خرابی چرخ')tips.add('چرخ معیوب را متوقف و از فهرست فعال خارج کنید. پس از تأیید مسئول تعمیر دوباره ارزیابی کنید.')
   if(['تعویض نخ','تعویض ماسوره','تعویض سوزن','پارگی نخ','تنظیم چرخ'].includes(l.cause))tips.add('ملزومات مدل بعد را پیش از تعویض آماده کنید و تنظیم چرخ را به مسئول فنی بسپارید.')
   if(['انتظار برش','انتظار کنترل کیفیت'].includes(l.cause))tips.add('ترتیب تحویل برش و نوبت کنترل کیفیت را با زمان دوخت هماهنگ کنید.')
   if(l.cause==='تعمیر و نگهداری')tips.add('سرویس پیشگیرانه را خارج از نوبت گلوگاه انجام دهید.')
   if(l.cause==='تعویض مدل')tips.add('مدل‌های با تنظیم مشابه را پشت سر هم بچینید.')
   if(l.cause==='انتظار مواد')tips.add('مواد نوبت بعد را پیش از پایان شیفت آماده کنید.')
   if(l.cause==='تهویه و دما')tips.add('تهویه و دمای محل توقف را پیش از شروع شیفت بررسی کنید.')
  }
  if(j.logs.some(l=>!valid(lost(l),1440)))factors.push('دقایق اتلاف برق نیازمند داده است.')
  if(j.actual.some(a=>!valid(a.waste)||!valid(a.rework)))factors.push('برای تحلیل کیفیت، ضایعات و دوباره‌کاری روزانه نیازمند داده است.')
  if(j.logs.some(l=>l.stop>0))factors.push('توقف ثبت‌شدهٔ شیفت‌ها در خروجی واقعی منعکس شده و دوباره کسر نمی‌شود.')
  if(empirical<physical)tips.add('خروجی روزانه زیر سقف مراحل است. زمان انتظار بین مراحل و کسری مواد را اندازه بگیرید.')
  if(!tips.size)tips.add('یک نوبت آزمایشی در '+bottleneck.name+' ثبت و نرخ سالم آن را با برنامه مقایسه کنید.')
  rows.push({name,unit:j.unit,normal:pack(daily),withPower,ceiling:withPower?Math.min(physical,Math.floor(Math.min(...power))):null,physical,bottleneck:bottleneck.name,
   count:observed.length,range:observed.length?[Math.min(...observed),Math.max(...observed)]:null,
   tips:[...tips],losses,factors,mean:empirical,week,days:workdays})
 }
 return rows.length?{rows}:fail('یک مدل اضافه کنید.')
}
