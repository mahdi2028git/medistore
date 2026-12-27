import {solar,tehranToday,monthDates} from './saba-survey.mjs'
import {quantity} from './saba-order-plan.mjs'
export const isSetComponent=(shop,code)=>String(shop)==='1'&&(/^302\d{4}$/.test(String(code))||String(code)==='3030003')
export const finalPlannerGoods=(catalog,shop)=>catalog.filter(g=>String(g.shop)===String(shop)&&['عدد','ست'].includes(g.basis)&&(!isSetComponent(shop,g.code)||(['3020005','3030003'].includes(String(g.code))&&g.active===true&&g.saleable===true&&!!g.model&&g.kind==='محصول تولیدی')))
export function validPlanScope(month,shop){
 return typeof month==='string'&&/^14\d{2}\/\d{2}$/.test(month)&&solar(month+'/01')===month+'/01'&&['1','2'].includes(shop)
}
const limits={regular:1000000,special:1000000,freeFinished:1000000,openingCut:1000000,lead:365,safety:365,review:365,min:1000000,max:1000000,carry:1000000,cutCap:1000000,finishCap:1000000,priorManual:1000000}
const blank=x=>x==null||x===''
function requireQty(v,max=1000000){if(blank(v))return null;const n=quantity(v,max);if(n===null)throw Error('مقدار عددی نامعتبر است.');return n}
function requireBool(v){if(v===undefined)return false;if(typeof v!=='boolean')throw Error('تأیید نامعتبر است.');return v}
function dateInMonth(date,month){return typeof date==='string'&&solar(date)===date&&date.slice(0,7)===month}
export function normalizeProductionPlan(input,month,shop,catalog,today=tehranToday()){
 if(!validPlanScope(month,shop)||!input||typeof input!=='object'||Array.isArray(input))throw Error('ماه و کارگاه نامعتبر است.')
 if(!dateInMonth(input.from,month)||!Array.isArray(input.closed)||input.closed.length>31||input.closed.some(d=>!dateInMonth(d,month))||new Set(input.closed).size!==input.closed.length)throw Error('تاریخ شروع یا تعطیلی‌های ماه نامعتبر است.')
 const goods=finalPlannerGoods(catalog,shop)
 if(!Array.isArray(input.rows)||input.rows.length>goods.length)throw Error('فهرست کالا نامعتبر است.')
 const seen=new Set(),rows=[]
 for(const raw of input.rows){
  if(!raw||typeof raw!=='object'||!/^\d{7}$/.test(String(raw.code))||seen.has(String(raw.code)))throw Error('کد کالا تکراری یا نامعتبر است.')
  const code=String(raw.code),g=goods.find(x=>String(x.code)===code&&x.basis===raw.unit)
  if(!g)throw Error('کالا یا واحد معتبر برای این کارگاه نیست.')
  const row={code,name:g.name,unit:g.basis,actual:{}}
  for(const [key,max] of Object.entries(limits))row[key]=requireQty(raw[key],max)
  for(const key of ['submitted','capacityConfirmed'])row[key]=requireBool(raw[key])
  if(raw.priorSource!=null&&typeof raw.priorSource!=='string')throw Error('منبع سفارش نامعتبر است.')
  row.priorSource=String(raw.priorSource??'').trim();if(row.priorSource.length>160)throw Error('منبع سفارش بیش از حد طولانی است.')
  if(raw.actual!=null&&(typeof raw.actual!=='object'||Array.isArray(raw.actual)))throw Error('ثبت روزانه نامعتبر است.')
  const entries=Object.entries(raw.actual??{});if(entries.length>31)throw Error('تعداد روزهای ثبت نامعتبر است.')
  for(const [date,value] of entries){
   if(!dateInMonth(date,month)||date>today||!value||typeof value!=='object'||Array.isArray(value))throw Error('ثبت واقعی باید در روز گذشته یا امروز همین ماه باشد.')
   const finish=requireQty(value.finish),cut=requireQty(value.cut),finishVerified=requireBool(value.finishVerified)
   if(finishVerified&&finish===null)throw Error('تأیید تولید بدون تعداد معتبر ممکن نیست.')
   if(finish!==null||cut!==null)row.actual[date]={finish,cut,finishVerified}
  }
  seen.add(code);rows.push(row)
 }
 return {from:input.from,closed:[...input.closed].sort(),rows,allocationsConfirmed:requireBool(input.allocationsConfirmed),historyInitialized:true}
}
