// Independent Saba planning review. All movements are drafts; no operational stock writes.
import {solar,digits,isSabaHoliday} from './saba-survey.mjs'
import {monthDays} from './saba-period.mjs'
import {stations} from './saba-cutting.mjs'
const stationBy=new Map(stations.map(s=>[s.code,s]))
const routes={'11':'12','21':'22','31':'32'}
const clean=v=>typeof v==='string'?v.trim():''
const ref=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v)?v:null
const sku=v=>typeof v==='string'&&/^\d{7}$/.test(v)?v:null
const work=v=>['1','2'].includes(String(v))?String(v):null
const title=v=>typeof v==='string'&&v.trim()&&v.trim().length<=180&&!/[\u0000-\u001f]/.test(v)?v.trim():null
const rawNum=(v,unit)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100000000&&(unit==='متر'||unit==='کیلوگرم'||unit==='سانتی متر'||unit==='گرم'?Math.abs(v-Math.round(v*1e6)/1e6)<1e-8:Number.isSafeInteger(v))?v:null
const validUnit=v=>['متر','عدد','قطعه','ست','بسته','جفت','کیلوگرم','گرم','سانتی متر','رول'].includes(v)
const validStation=(id,w)=>stationBy.get(id)?.workshop===w
const day=v=>typeof v==='string'?solar(v):null
const safeRows=(rows,max,parse,key)=>{
 if(!Array.isArray(rows)||rows.length>max)throw Error('تعداد یا ساختار ردیف‌ها معتبر نیست.')
 const seen=new Set()
 return rows.map(r=>{
  if(!r||typeof r!=='object'||Array.isArray(r))throw Error('ردیف معتبر نیست.')
  const v=parse(r);if(!v)throw Error('تاریخ، کد، واحد، مسیر انبار یا وضعیت ردیف را بررسی کنید.')
  const k=key(v);if(seen.has(k))throw Error('شناسه یا ردیف تکراری است.');seen.add(k);return v
 })
}
export const movementKey=r=>[r.source,r.reportId,r.rowId,r.kind].join('|')
const observationKey=r=>[r.date,r.workshop,r.station,r.stage,r.sku,r.unit].join('|')
const stockKey=r=>[r.workshop,r.station,r.sku,r.unit].join('|')
export function validateMovement(r,asOf){
 const date=day(r.date),workshop=work(r.workshop),reportId=ref(r.reportId),rowId=ref(r.rowId),code=sku(r.sku),quantity=rawNum(r.quantity,r.unit)
 if(!date||date>asOf||!workshop||!reportId||!rowId||!code||quantity===null||quantity===0||!validStation(r.from,workshop)||r.source!=='google-v24')return null
 const source=stationBy.get(r.from)
 if(!source.cut)return null
 if(r.kind==='rawIssue'&&r.unit==='متر'&&r.status==='pending_review'&&(r.to===null||r.to===''))return {source:r.source,date,workshop,reportId,rowId,kind:r.kind,from:r.from,to:null,sku:code,quantity,unit:r.unit,status:r.status}
 if(r.kind==='cutReceipt'&&r.unit==='عدد'&&r.status==='pending_receipt'&&routes[r.from]===r.to&&validStation(r.to,workshop)){
  const g=Number(code.slice(0,3))
  if(r.from==='11'&&!(g>=201&&g<=218)||r.from==='21'&&g!==250||r.from==='31'&&g!==203)return null
  return {source:r.source,date,workshop,reportId,rowId,kind:r.kind,from:r.from,to:r.to,sku:code,quantity,unit:r.unit,status:r.status}
 }
 return null
}
function stageAllowed(station,stage){
 const s=stationBy.get(station)
 return stage==='cut'&&s?.cut||stage==='sewing'&&['12','13','13-W2','22','32'].includes(station)||stage==='final'&&s?.packing
}
function parseObservation(r,asOf){
 const date=day(r.date),workshop=work(r.workshop),code=sku(r.sku),name=title(r.name),sourceRef=ref(r.sourceRef),unit=r.unit,quantity=rawNum(r.quantity,unit)
 if(!date||date>asOf||!workshop||!validStation(r.station,workshop)||!stageAllowed(r.station,r.stage)||!code||!name||!sourceRef||!['google-v24','meditoos','sepidar-verified'].includes(r.source)||r.verified!==true||!['عدد','قطعه','ست'].includes(unit)||quantity===null)return null
 // A row is a confirmed daily total at the indicated stage/SKU; refuse a second source for that day.
 if(r.stage==='cut'&&!['عدد','قطعه'].includes(unit)||r.stage==='final'&&unit==='قطعه')return null
 if(r.stage==='final'&&r.station==='41'&&!['3100001','3100002'].includes(code))return null
 const evidence=safeRows(r.evidence??[],800,e=>ref(e.reportId)&&ref(e.rowId)?{reportId:e.reportId,rowId:e.rowId}:null,e=>e.reportId+'|'+e.rowId)
 if(r.source==='google-v24'&&!evidence.length)return null
 return {date,workshop,station:r.station,stage:r.stage,sku:code,name,source:r.source,sourceRef,unit,quantity,verified:true,evidence}
}
const round6=n=>Math.round(n*1e6)/1e6
const nullableNumber=(v,unit)=>v===null?null:rawNum(v,unit)
function parsePattern(r,asOf){
 const date=day(r.date),workshop=work(r.workshop),reportId=ref(r.reportId),rowId=ref(r.rowId),productCode=sku(r.productCode),materialCode=r.materialCode===null?null:sku(r.materialCode)
 if(!date||date>asOf||!workshop||!validStation(r.station,workshop)||!stationBy.get(r.station)?.cut||!reportId||!rowId||!productCode||r.materialCode!==null&&!materialCode)return null
 const checks=[['actual','عدد'],['metersPerUnit','متر'],['measuredNetMeters','متر'],['wasteMeters','متر']]
 const v=Object.fromEntries(checks.map(([k,u])=>[k,nullableNumber(r[k],u)]))
 if(checks.some(([k])=>r[k]!==null&&v[k]===null)||v.metersPerUnit===0)return null
 const revision=r.revision===null?null:title(r.revision)
 if(r.revision!==null&&!revision||v.metersPerUnit!==null&&(!materialCode||!revision))return null
 const expectedNetMeters=v.actual!==null&&v.metersPerUnit!==null?round6(v.actual*v.metersPerUnit):null
 const varianceMeters=expectedNetMeters!==null&&v.measuredNetMeters!==null?round6(v.measuredNetMeters-expectedNetMeters):null
 // Do not allow an imported theoretical number to alter the reference coefficient or actual output.
 if((r.expectedNetMeters!==undefined&&r.expectedNetMeters!==expectedNetMeters)||(r.varianceMeters!==undefined&&r.varianceMeters!==varianceMeters))return null
 return {date,workshop,station:r.station,reportId,rowId,productCode,materialCode,revision,...v,expectedNetMeters,varianceMeters}
}
function parseStock(r,asOf){
 const date=day(r.date),workshop=work(r.workshop),code=sku(r.sku),name=title(r.name),sourceRef=ref(r.sourceRef),unit=r.unit,quantity=rawNum(r.quantity,unit)
 if(!date||date>asOf||!workshop||!validStation(r.station,workshop)||!code||!name||!sourceRef||!validUnit(unit)||quantity===null||!['sepidar-verified','physical-count'].includes(r.source)||r.verified!==true)return null
 return {date,workshop,station:r.station,sku:code,name,source:r.source,sourceRef,unit,quantity,verified:true}
}
export function blankFlow(asOf){return {schema:1,company:'saba',asOf,movements:[],stock:[],observations:[],patterns:[],closures:[]}}
export function validateFlowSnapshot(input){
 if(!input||input.schema!==1||input.company!=='saba'||!day(input.asOf))throw Error('فایل باید گزارش صبا با تاریخ مبنای معتبر باشد.')
 const asOf=day(input.asOf)
 const movements=safeRows(input.movements??[],4000,r=>validateMovement(r,asOf),movementKey)
 const stock=safeRows(input.stock??[],5000,r=>parseStock(r,asOf),stockKey)
 const observations=safeRows(input.observations??[],5000,r=>parseObservation(r,asOf),observationKey)
 const evidenceKeys=new Set();for(const r of observations){const ids=r.evidence.length?r.evidence.map(e=>r.source+'|'+e.reportId+'|'+e.rowId):[r.source+'|'+r.sourceRef];for(const key of ids){if(evidenceKeys.has(key))throw Error('مرجع خروجی واقعی بیش از یک‌بار استفاده شده است.');evidenceKeys.add(key)}}
 const patterns=safeRows(input.patterns??[],4000,r=>parsePattern(r,asOf),r=>r.reportId+'|'+r.rowId)
 const closures=safeRows(input.closures??[],100,r=>{const date=day(r.date),workshop=work(r.workshop),reason=title(r.reason);return date&&workshop&&reason?{date,workshop,reason}:null},r=>r.date+'|'+r.workshop)
 // Ref identity is independent of workshop/date; a repeated report + row cannot be moved to another workshop.
 const rows=new Map()
 for(const m of movements){const k=[m.source,m.reportId,m.rowId].join('|'),scope=[m.date,m.workshop,m.from].join('|');if(rows.has(k)&&rows.get(k)!==scope)throw Error('مرجع یک گزارش در کارگاه یا انبار دیگری تکرار شده است.');rows.set(k,scope)}
 return {schema:1,company:'saba',asOf,movements,stock,observations,patterns,closures}
}
export function mergeDraftMovements(snapshot,newRows){
 const prior=new Map(snapshot.movements.map(m=>[movementKey(m),m]))
 const incoming=safeRows(newRows,4000,r=>validateMovement(r,snapshot.asOf),movementKey)
 for(const m of incoming){const k=movementKey(m);if(prior.has(k)&&JSON.stringify(prior.get(k))!==JSON.stringify(m))throw Error('اطلاعات مرجع موجود تغییر کرده است؛ به جای ثبت مجدد، مدیر منبع را بررسی کند.');prior.set(k,m)}
 return validateFlowSnapshot({...snapshot,movements:[...prior.values()]})
}
export function assertRetainedDrafts(prior,next){
 if(!prior)return
 const m=new Map(next.movements.map(v=>[movementKey(v),v]))
 for(const row of prior.movements){const v=m.get(movementKey(row));if(!v||JSON.stringify(v)!==JSON.stringify(row))throw Error('حذف یا تغییر مستقیم گردش قبلی مجاز نیست؛ اصلاح جداگانه با مرجع جدید لازم است.')}
}
export const GOOGLE_MOVEMENT_HEADERS=['تاریخ','کارگاه','شناسه گزارش','شناسه ردیف','نوع سند پیشنهادی','انبار مبدا','انبار مقصد','کد کالا','مقدار','واحد','وضعیت']
export function parseGoogleMovementTSV(value,asOf){
 if(typeof value!=='string'||value.length>650000)throw Error('فایل/متن بیش از حد بزرگ است.')
 const lines=value.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()).map(x=>x.split('\t').map(c=>c.trim()))
 if(!lines.length||lines[0].length!==GOOGLE_MOVEMENT_HEADERS.length||lines[0].some((h,i)=>h!==GOOGLE_MOVEMENT_HEADERS[i]))throw Error('سربرگ کامل شیت «پیشنهاد گردش انبار صبا» را کپی کنید.')
 const records=lines.slice(1).map(l=>{
  if(l.length!==GOOGLE_MOVEMENT_HEADERS.length)throw Error('تعداد ستون‌های شیت یکسان نیست.')
  const [date,workshop,reportId,rowId,type,from,to,code,qty,unit,status]=l
  const w=digits(workshop).replace(/^کارگاه\s*/,'')
  const n=digits(qty).replace('٫','.')
  if(!/^\d+(?:\.\d{1,6})?$/.test(n))throw Error('مقدار باید عدد دقیق باشد؛ صفر یا اعشار ثبت‌شده را تغییر ندهید.')
  const k=type==='خروج ماده مصرف‌شده'?'rawIssue':type==='تحویل برش به دوخت'?'cutReceipt':null
  const state=status==='پیشنهاد؛ نیاز به تأیید مدیر'?'pending_review':status==='منتظر تأیید دریافت'?'pending_receipt':status
  return {source:'google-v24',date:digits(date),workshop:w,reportId,rowId,kind:k,from:digits(from),to:to?digits(to):null,sku:digits(code),quantity:Number(n),unit,status:state}
 })
 return safeRows(records,4000,r=>validateMovement(r,asOf),movementKey)
}
// Only the manager may assert a complete, reconciled daily import; pending receipt rows
// are not production observations. Aggregate distinct source report/row IDs once per daily group.
export const GOOGLE_DAILY_HEADERS=['تاریخ','کارگاه','ایستگاه','شماره پیگیری مشترک','شناسه ثبت وب','شناسه ردیف','کد کالا','نام کالا','ماده','کد ماده','تعداد کار انجام‌شده','واحد','مصرف دستی ثبت‌شده (متر)','ضایعات (متر)','تعداد قد','تعداد طاقه','متراژ هر طاقه','متراژ متغیر طاقه‌ها','بسته‌بندی گزارش‌شده','تأیید نهایی','مانده تأیید','هشدار','مرحله ایستگاه ترکیبی','کد فیزیکی انبار']
export function parseGoogleDailyTSV(value,asOf,confirmed){
 if(confirmed!==true)throw Error('مدیر باید کامل بودن و تطبیق خروجی روزانه با گزارش اصلی را تأیید کند.')
 if(typeof value!=='string'||value.length>650000)throw Error('متن بیش از حد بزرگ است.')
 const lines=value.replace(/^\uFEFF/,'').split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split('\t').map(c=>c.trim()))
 if(!lines.length||lines[0].length<GOOGLE_DAILY_HEADERS.length||GOOGLE_DAILY_HEADERS.some((h,i)=>h!==lines[0][i]))throw Error('سربرگ و تمام ستون‌های گزارش روزانه کار و مصرف صبا را کپی کنید.')
 const groups=new Map(),seen=new Set(),numeric=v=>{if(!clean(v))return null;if(!/^\d+$/.test(digits(v)))throw Error('تعداد واقعی یا تأییدشده عدد صحیح نیست.');return Number(digits(v))}
 for(const l of lines.slice(1)){
  if(l.length!==lines[0].length)throw Error('تعداد ستون‌های گزارش روزانه یکسان نیست.')
  const [d,shop,st,,reportId,rowId,code,name,,,actual,unit,,,,,,,,approved,,,phase]=l
  const date=day(digits(d)),workshop=work(digits(shop).replace(/^کارگاه\s*/,'')),station=digits(st),p=clean(phase)
  if(!date||date>asOf||!workshop||!validStation(station,workshop)||!sku(digits(code))||!title(name)||!ref(reportId)||!ref(rowId))throw Error('مرجع یا دادهٔ روزانهٔ یکی از ردیف‌ها نامعتبر است.')
  const sourceKey=reportId+'|'+rowId
  if(seen.has(sourceKey))throw Error('ردیف گزارش روزانه تکراری است.');seen.add(sourceKey)
  const stationMeta=stationBy.get(station)
  let stage=null,quantity=null
  if(['11','21','31'].includes(station)||station==='41'&&['cut','برش'].includes(p)){stage='cut';quantity=numeric(actual)}
  else if(['12','32'].includes(station)){stage='sewing';quantity=numeric(actual)}
  else if(stationMeta.packing){stage='final';quantity=numeric(approved)} // never use pending reported quantity
  if(stage===null||quantity===null||!['عدد','قطعه','ست'].includes(unit)||stage==='cut'&&unit==='ست'||stage==='final'&&unit==='قطعه')continue
  const row={date,workshop,station,stage,sku:digits(code),name,source:'google-v24',sourceRef:reportId,unit,quantity,verified:true,evidence:[{reportId,rowId}]},k=observationKey(row)
  const g=groups.get(k)
  if(g){g.quantity+=row.quantity;g.evidence.push(...row.evidence)}else groups.set(k,row)
 }
 return safeRows([...groups.values()],5000,r=>parseObservation(r,asOf),observationKey)
}
export const GOOGLE_PATTERN_HEADERS=['تاریخ','کارگاه','ایستگاه','شناسه گزارش','شناسه ردیف','کد برش','کد ماده','تعداد واقعی','ضریب ثابت متر','منبع ضریب','مصرف نظری متر','مصرف خالص واقعی متر','ضایعات واقعی متر','اختلاف مصرف با الگو متر','وضعیت']
export function parseGooglePatternTSV(value,asOf){
 if(typeof value!=='string'||value.length>650000)throw Error('متن بیش از حد بزرگ است.')
 const lines=value.replace(/^\uFEFF/,'').split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split('\t').map(c=>c.trim()))
 if(!lines.length||lines[0].length!==GOOGLE_PATTERN_HEADERS.length||GOOGLE_PATTERN_HEADERS.some((h,i)=>h!==lines[0][i]))throw Error('سربرگ شیت کنترل ضریب ثابت صبا را کپی کنید.')
 const n=v=>{if(!clean(v))return null;const x=digits(v).replace('٫','.');if(!/^-?\d+(?:\.\d{1,6})?$/.test(x))throw Error('عدد یا مقدار نامعلوم معتبر نیست.');return Number(x)}
 return safeRows(lines.slice(1).map(cells=>({cells})),4000,({cells:l})=>{
  if(l.length!==GOOGLE_PATTERN_HEADERS.length)return null
  const [date,workshop,station,reportId,rowId,productCode,materialCode,actual,metersPerUnit,revision,expected,measured,waste,variance]=l
  return parsePattern({date:digits(date),workshop:digits(workshop).replace(/^کارگاه\s*/,''),station:digits(station),reportId,rowId,productCode:digits(productCode),materialCode:materialCode?digits(materialCode):null,actual:n(actual),metersPerUnit:n(metersPerUnit),revision:revision||null,expectedNetMeters:n(expected),measuredNetMeters:n(measured),wasteMeters:n(waste),varianceMeters:n(variance)},asOf)
 },r=>r.reportId+'|'+r.rowId)
}
export function mergePatterns(snapshot,rows){
 const key=r=>r.reportId+'|'+r.rowId,prior=new Map((snapshot.patterns??[]).map(r=>[key(r),r]))
 for(const row of safeRows(rows,4000,r=>parsePattern(r,snapshot.asOf),key)){
  if(prior.has(key(row))&&JSON.stringify(prior.get(key(row)))!==JSON.stringify(row))throw Error('ضریب/خروجی همان مرجع تغییر کرده؛ ابتدا منبع بررسی شود.')
  prior.set(key(row),row)
 }
 return validateFlowSnapshot({...snapshot,patterns:[...prior.values()]})
}
export function mergeObservations(snapshot,rows){
 const prior=new Map(snapshot.observations.map(r=>[observationKey(r),r]))
 for(const row of safeRows(rows,5000,r=>parseObservation(r,snapshot.asOf),observationKey)){
  const existing=prior.get(observationKey(row))
  if(existing&&JSON.stringify(existing)!==JSON.stringify(row))throw Error('خروجی همان روز/ایستگاه/کالا قبلاً ثبت شده؛ دو منبع را با هم جمع نکنید.')
  prior.set(observationKey(row),row)
 }
 return validateFlowSnapshot({...snapshot,observations:[...prior.values()]})
}
// Observed stock and pending directions are separate; no suggestion is booked or applied to the balance.
export function draftStockView(snapshot){
 const by=new Map()
 const entry=(r,station)=>{const o={workshop:r.workshop,station,sku:r.sku,unit:r.unit,name:r.name??null,observed:null,stockDate:null,sourceRef:null,pendingIssue:0,pendingReceipt:0};const k=stockKey(o);if(!by.has(k))by.set(k,o);return by.get(k)}
 for(const s of snapshot.stock){const o=entry(s,s.station);Object.assign(o,{name:s.name,observed:s.quantity,stockDate:s.date,sourceRef:s.sourceRef})}
 for(const m of snapshot.movements){const o=entry(m,m.kind==='rawIssue'?m.from:m.to);const field=m.kind==='rawIssue'?'pendingIssue':'pendingReceipt';o[field]=Math.round((o[field]+m.quantity)*1e6)/1e6}
 return [...by.values()].sort((a,b)=>a.workshop.localeCompare(b.workshop)||a.station.localeCompare(b.station)||a.sku.localeCompare(b.sku)||a.unit.localeCompare(b.unit))
}
function shiftDay(date,delta){
 let [y,m,d]=date.split('/').map(Number)
 const pad=n=>String(n).padStart(2,'0'),max=()=>monthDays(y+'-'+pad(m))
 if(delta===1){if(++d>max()){d=1;if(++m===13){m=1;y++}}}
 else if(--d===0){if(--m===0){m=12;y--}d=max()}
 return y+'/'+pad(m)+'/'+pad(d)
}
export function calendar10(asOf,direction){
 const out=[];let date=asOf
 for(let n=0;n<10;n++){if(direction==='next'||n)date=shiftDay(date,direction==='next'?1:-1);out.push(date)}
 return direction==='next'?out:out.reverse()
}
export function tenDaySuggestions(snapshot){
 const past=calendar10(snapshot.asOf,'past'),next=calendar10(snapshot.asOf,'next'),by=new Map()
 const daysFor=w=>next.filter(d=>!isSabaHoliday(d)&&!snapshot.closures.some(c=>c.workshop===w&&c.date===d))
 for(const o of snapshot.observations){
  // Do not count working on a normally closed date as typical future capacity.
  if(!past.includes(o.date)||isSabaHoliday(o.date)||snapshot.closures.some(c=>c.workshop===o.workshop&&c.date===o.date))continue
  const k=[o.workshop,o.station,o.stage,o.sku,o.unit].join('|'),g=by.get(k)||{workshop:o.workshop,station:o.station,stage:o.stage,sku:o.sku,name:o.name,unit:o.unit,days:[]}
  g.days.push({date:o.date,quantity:o.quantity,source:o.source,sourceRef:o.sourceRef});by.set(k,g)
 }
 const rows=[...by.values()].map(g=>{
  const calendar=daysFor(g.workshop),sampleDays=g.days.length,conservativeDaily=sampleDays>=3?Math.min(...g.days.map(d=>d.quantity)):null
  return {...g,days:g.days.sort((a,b)=>a.date.localeCompare(b.date)),sampleDays,planDates:calendar,conservativeDaily,illustrativeQuantity:conservativeDaily===null?null:conservativeDaily*calendar.length,isIndependent:true}
 })
 return {past,next,workdays:{'1':daysFor('1'),'2':daysFor('2')},rows}
}
