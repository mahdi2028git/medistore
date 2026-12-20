const calendar=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'})
export const digits=x=>String(x??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)&15)
export function jalali(date=new Date()){
 const parts=calendar.formatToParts(date)
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('/')
}
const day=86400000
export function parseDate(input){
 const m=digits(input).trim().match(/^(14\d\d)[/-](\d{1,2})[/-](\d{1,2})$/)
 if(!m)return null
 const [,y,mo,d]=m
 if(+mo<1||+mo>12||+d<1||+d>31)return null
 const target=[y,mo.padStart(2,'0'),d.padStart(2,'0')].join('/')
 const approx=Date.UTC(+y+621,2,20,8)+day*(Math.min(6,mo-1)*31+Math.max(mo-7,0)*30+(d-1))
 for(let i=-2;i<=2;i++)if(jalali(approx+i*day)===target)return approx+i*day
 return null
}
const integer=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9
export function observed(samples){
 if(!samples.length)return null
 const dates=samples.map(x=>parseDate(x.date))
 if(dates.includes(null)||new Set(dates).size!==dates.length||samples.some(x=>!integer(x.good)))return null
 return {rate:samples.reduce((s,x)=>s+x.good,0)/samples.length,count:samples.length,
  from:jalali(Math.min(...dates)),until:jalali(Math.max(...dates))}
}
export const costs=['material','labor','overhead','packing','waste']
export function estimate(x){
 const result={actual:observed(x.samples),time:null,cost:null}
 const fail=reason=>({...result,reason})
 if(!integer(x.qty)||x.qty<1)return fail('تعداد سالم درخواستی را وارد کنید.')
 const missing=costs.filter(k=>!Number.isFinite(x[k])||x[k]<0)
 result.missing=missing
 if(!missing.length&&['ریال','تومان'].includes(x.currency)){
  const unit=costs.reduce((sum,k)=>sum+x[k],0)
  if(Number.isSafeInteger(Math.round(unit*x.qty*100)))result.cost={unit,total:Math.round(unit*x.qty*100)/100,currency:x.currency}
 }
 const start=parseDate(x.start)
 if(!start||!x.calendarOK||x.off.length>=7)return fail('تاریخ و روزهای تعطیل را بررسی و تقویم را تأیید کنید.')
 const due=parseDate(x.due)
 if(Object.hasOwn(x,'due')&&(!due||due<start||due-start>=3660*day))
  return fail('تاریخ شمسی موردنیاز را از شروع تا ده سال بعد وارد کنید.')
 const holidays=new Set(x.holidays.map(parseDate))
 if(holidays.has(null))return fail('تاریخ تعطیل معتبر نیست.')
 if(!x.routeOK||!x.steps.length||x.steps.some(s=>!s.name.trim()||!integer(s.rate)))return fail('نام و نرخ سالم روزانهٔ همهٔ مراحل و تأیید مسیر لازم است.')
 const limits=x.steps.map(s=>({...s}))
 if(x.basis==='ست'){
  if(!x.parts.length||x.parts.some(p=>!p.name.trim()||!integer(p.good)||!integer(p.need)||!p.need))return fail('نام، تأمین سالم روزانه و نیاز هر جزء ست را وارد کنید.')
  for(const p of x.parts)limits.push({name:'جزء ست · '+p.name,rate:Math.floor(p.good/p.need)})
 }
 const tight=limits.reduce((a,b)=>a.rate<=b.rate?a:b)
 result.bottleneck=tight.name
 result.ceiling=tight.rate
 if(!['actual','plan'].includes(x.mode))return fail('مبنای محاسبهٔ زمان را انتخاب کنید.')
 if(x.mode==='actual'&&!result.actual)return fail('نمونهٔ واقعی معتبر برای همین کالا و کارگاه ثبت نشده است.')
 const rate=x.mode==='actual'?Math.min(result.actual.rate,tight.rate):tight.rate
 result.rate=rate

 if(![x.shift,x.stop,x.power,x.setup,x.busy].every(integer)||!x.shift||x.shift>1440||x.stop+x.power>=x.shift)
  return fail('دقایق شیفت، توقف، برق، آماده‌سازی و بار قبلی را تکمیل کنید. زمان مفید باید مثبت باشد.')
 // Rate is already healthy output. Only additional nonoverlapping losses apply.
 const minutes=x.shift-x.stop-x.power
 if(due){
  let workdays=0
  for(let d=start;d<=due;d+=day){
   if(!x.off.includes(new Date(d).getUTCDay())&&!holidays.has(d))workdays++
  }
  const usable=Math.max(0,workdays*minutes-x.setup-x.busy)
  const available=Math.min(x.qty,Math.floor(usable*rate/x.shift+1e-10))
  result.deadline={available,shortfall:x.qty-available}
 }
 if(!rate)return fail('خروجی روزانه صفر است؛ تاریخ اتمام قابل برآورد نیست.')
 const required=Math.ceil((x.setup+x.busy+x.qty*x.shift/rate)/minutes-1e-10)
 if(required>3660)return fail('بازه از سقف محاسبهٔ ۱۰ سال بیشتر است.')
 let worked=0
 for(let i=0;i<3660;i++){
  const date=start+i*day
  if(x.off.includes(new Date(date).getUTCDay())||holidays.has(date))continue
  if(++worked===required){
   result.time={days:worked,finish:jalali(date)}
   return result
  }
 }
 return fail('تقویم برای تکمیل کار در ۱۰ سال کافی نیست.')
}
