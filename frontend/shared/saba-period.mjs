import {capacityReport, normalizeCapacity, monthOK} from './saba-capacity.mjs'

const valid = (n,max=50000000) => Number.isInteger(n) && n>=0 && n<=max
const key = s => String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)&15).toLowerCase()
export function monthDays(month){
 if(!monthOK(month)) return 0
 const m=Number(month.slice(-2))
 if(m!==12) return m<=6?31:30
 const year=Number(month.slice(0,4))
 const fmt=new Intl.DateTimeFormat('en-US-u-ca-persian',{day:'numeric',month:'numeric',timeZone:'UTC'})
 for(let day=17;day<=22;day++) if(fmt.format(Date.UTC(year+622,2,day))==='12/30') return 30
 return 29
}

// Persian date, evaluated in the same calendar as Tehran's report date.
const newYearWeekdays=new Map()
// Calendar Center, University of Tehran: official Iranian calendar editions.
// https://calendar.ut.ac.ir/ . 1405 edition, Dey verified 2026-12-29 against the published University calendar: 2 and 16 Dey are national holidays; 1 Dey is not.
// These lists include national holidays even if
// they coincide with the regular Saba Thursday/Friday closure. Do not treat
// an unsupported year as if its official calendar were fully known.
const officialHolidays={
 1405:{1:[1,2,3,4,12,13,25],2:[],3:[6,14,15],4:[3,4],5:[13,21,22,30],6:[8],7:[],8:[22],9:[],10:[2,16],11:[4,22],12:[9,19,20,29]},
 1406:{1:[1,2,3,4,12,13,14],2:[27],3:[4,14,15,24,25],4:[],5:[3,11,12,20,29],6:[],7:[],8:[11],9:[21],10:[5,23],11:[22,28],12:[8,9,29]}
}
export const officialCalendarKnown=month=>monthOK(month)&&Object.hasOwn(officialHolidays,Number(month.slice(0,4)))
export function isOfficialHoliday(month,day){
 return !!officialHolidays[Number(String(month).slice(0,4))]?.[Number(String(month).slice(-2))]?.includes(day)
}
export function sabaWeekday(month,day){
 if(!monthOK(month)||!Number.isInteger(day)||day<1||day>monthDays(month))return null
 const year=Number(month.slice(0,4)),m=Number(month.slice(-2))
 if(!newYearWeekdays.has(year)){
  const fmt=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tehran'})
  for(let d=18;d<=23;d++){
   const date=new Date(Date.UTC(year+621,2,d,12))
   const parts=Object.fromEntries(fmt.formatToParts(date).map(p=>[p.type,p.value]))
   if(+parts.day===1&&+parts.month===1&&+parts.year===year){newYearWeekdays.set(year,date.getUTCDay());break}
  }
 }
 if(!newYearWeekdays.has(year))return null
 return (newYearWeekdays.get(year)+(m<=7?(m-1)*31:186+(m-7)*30)+day-1)%7
}
export function isSabaClosedDay(month,day){const weekday=sabaWeekday(month,day);return weekday===4||weekday===5}
export function isSabaPlanningClosedDay(month,day){return isOfficialHoliday(month,day)||isSabaClosedDay(month,day)}

// Each slot belongs to a physical resource, never to a workshop or product.
export function periodPlan({month,start,end,slots,jobs,confirmed}){
 const fail=reason=>({reason,results:[]})
 if(!valid(end,monthDays(month))||!valid(start,end)||!start) return fail('بازه نامعتبر است')
 const ledger=new Map(), seen=new Set()
 for(const s of slots){
  if(!valid(s.day,end)||s.day<start||![1,2].includes(s.shift)||!key(s.id)||
    !valid(s.minutes,1440)||!valid(s.loss,s.minutes)) return fail('تقویم و غیبت یا توقف منبع را کامل کنید')
  if(isSabaPlanningClosedDay(month,s.day))return fail('روز تعطیل رسمی یا پنجشنبه و جمعه است؛ شیفت برنامه‌ریزی را حذف کنید.')
  const k=[s.day,s.shift,key(s.id)].join('/')
  if(ledger.has(k))return fail('منبع تکراری در یک شیفت')
  ledger.set(k,{...s,left:s.minutes-s.loss})
 }
 const results=[]
 for(const job of jobs){
  const row=normalizeCapacity(job.row)
  if(!row?.unit||!row.confirmed||row.month!==month||row.steps.length!==job.mix.length)
   return fail('واحد، ماه و مسیر تأییدشدهٔ کالا را بررسی کنید')
  const id=row.workshop+'/'+key(row.product)
  if(seen.has(id))return fail('کالا در این کارگاه تکراری است')
  seen.add(id)
  for(const [i,step] of row.steps.entries()){
   const mix=job.mix[i]
   if(!mix.length)return fail('تخصیص همهٔ مراحل را وارد کنید')
   step.plan=0
   for(const a of mix){
    if(!valid(a.time,1440)||!key(a.person)||!key(a.machine))return fail('نفر، ماشین یا دستی و زمان لازم است')
    for(const [name,type] of [[a.person,'person'],[a.machine,'machine']]){
     if(type==='machine'&&key(name)==='دستی')continue
     const slot=ledger.get([a.day,a.shift,key(name)].join('/'))
     if(!slot||slot.type!==type)return fail('منبع در این شیفت تعریف نشده است')
     slot.left-=a.time
     if(slot.left<0)return fail('بیش از ظرفیت '+name+' در روز '+a.day+' شیفت '+a.shift)
    }
    step.plan+=a.time
   }
  }
  const estimate=capacityReport(row)
  // Measured zero good output is distinct from an absent observation.
  const zero=row.steps.find((s,i)=>s.plan===0||(s.logs.length&&estimate.stages[i].good===0))
  const ceiling=zero?0:estimate.capacity
  const logs=row.steps.at(-1).logs.filter(l=>l.day>=start&&l.day<=end)
  const actual=logs.length?logs.reduce((n,l)=>n+(row.unit==='set'?l.goodSets:l.good),0):null
  results.push({ceiling,bottleneck:zero?.name??estimate.bottleneck,actual,
   variance:actual!==null&&valid(job.target)?actual-job.target:null,
   covered:ceiling!==null&&valid(job.demand)?Math.min(ceiling,job.demand):null,
   stages:estimate.stages.map((s,i)=>({...s,allocated:row.steps[i].plan,
    shifts:row.steps[i].logs.filter(l=>l.day>=start&&l.day<=end)}))})
 }
 if(!confirmed||!jobs.length)return fail('کامل بودن تقویم و ترکیب کار را تأیید کنید')
 return {results,remaining:Array.from(ledger.values())}
}
