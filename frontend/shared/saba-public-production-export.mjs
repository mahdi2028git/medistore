import {solar} from './saba-survey.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
import {aggregateObservedCapacity,aggregateObservedPeriodCapacity} from './saba-observed-daily-capacity.mjs'
import {publicProposedMetrics} from './saba-public-proposed-goal.mjs'

const stages=[['cut','برش'],['intermediate','محصول نیمه‌ساخته'],['set','ست']]
const units=new Set(['عدد','قطعه','برش','ست'])
const validDate=d=>typeof d==='string'&&solar(d)===d
const validQty=q=>typeof q==='number'&&Number.isFinite(q)&&q>=0
const present=q=>validQty(q)?Math.round(q):'ثبت نشده'
// Accept exclusively the already-public aggregate snapshot and allowlisted
// visible stages and units. Do not copy any extra record properties into files.
export function publicProductionPlan({snapshot,shop,month,today,workingDays,suppressProposals=false}={}){
 if(!['1','2'].includes(String(shop))||!validDate(month+'/01')||!validDate(today)||!Array.isArray(workingDays))throw Error('invalid public scope')
 const dates=[...new Set(workingDays.filter(d=>validDate(d)&&d.slice(0,7)===month&&!isPlanningHoliday(d)))].sort()
 const rows=(snapshot?.rows??[]).filter(r=>r.workshop===String(shop)&&validDate(r.date)&&r.date<=today)
 const groups=new Map()
 for(const d of rows){if(isPlanningHoliday(d.date))continue;for(const r of d.actualTotals??[]){if(!stages.some(([stage])=>stage===r.stage)||!units.has(r.unit)||!validQty(r.quantity))continue
  const key=r.stage+'|'+r.unit;if(!groups.has(key))groups.set(key,{stage:r.stage,unit:r.unit,days:[]});groups.get(key).days.push({date:d.date,quantity:r.quantity})
 }}
 const ranges=[...groups.values()]
 const headings=['مرحله','واحد','هدف پیشنهادی','تعداد ثبت‌شده','حداقل ظرفیت تولید','حداکثر ظرفیت تولید']
 function period(from,to,scope){
  if(!from||!to)return []
  const asOf=today<to?today:to,allowed=new Set(dates.filter(d=>d>=from&&d<=to&&d<=asOf))
  const result=[]
  for(const [stage,label] of stages){
   const caps=scope==='day'?aggregateObservedCapacity(ranges,stage,from,today):aggregateObservedPeriodCapacity(ranges,stage,from,today,month,scope)
   const counts=new Map()
   for(const g of ranges.filter(r=>r.stage===stage))for(const d of g.days.filter(d=>allowed.has(d.date)))counts.set(g.unit,(counts.get(g.unit)||0)+d.quantity)
   const actual=[...counts].map(([unit,total])=>({unit,actual:{total,complete:false,known:1}}))
   const goals=suppressProposals?actual:publicProposedMetrics(month,stage,from,to,asOf,today,dates,ranges,actual,scope)
   for(const unit of new Set([...caps.map(c=>c.unit),...counts.keys(),...goals.map(g=>g.unit)])){
    const c=caps.find(x=>x.unit===unit),g=goals.find(x=>x.unit===unit)
    if(c?.minimum==null&&c?.maximum==null&&!counts.has(unit)&&g?.target?.total==null)continue
    result.push([label,unit,present(g?.target?.total),present(counts.get(unit)),present(c?.minimum),present(c?.maximum)])
   }
  }
  return result
 }
 const notes=[['اطلاعات','مقدار'],['کارگاه',String(shop)],['ماه',month],['آخرین سابقه عمومی',validDate(snapshot?.asOf)?snapshot.asOf:'نامعلوم'],['روزهای کاری',dates.length],['هدف پیشنهادی',suppressProposals?'هدف پایه در برنامه کالاها آمده است.':'برابر میانگین نیمه بالای ظرفیت ثبت‌شده؛ سفارش قطعی نیست'],['تعداد ثبت‌شده','فقط سوابق عمومی روزهای کاری؛ گزارش نرسیده صفر نیست'],['واحد','عدد و ست و مرحله جدا؛ روزهای تعطیل حذف شده‌اند']]
 const daily=[['تاریخ شمسی',...headings]],decade=[['دهه',...headings]],monthly=[headings]
 for(const d of dates)daily.push(...period(d,d,'day').map(r=>[d,...r]))
 if(dates.length)monthly.push(...period(dates[0],dates.at(-1),'month'))
 for(let n=1;n<=3;n++){const ds=dates.filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===n);if(ds.length)decade.push(...period(ds[0],ds.at(-1),String(n)).map(r=>[n,...r]))}
 return [{name:'راهنما',rows:notes},{name:'ماهانه',rows:monthly},{name:'دهه ها',rows:decade},{name:'روزانه',rows:daily}]
}
