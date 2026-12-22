// Private source imports are deliberately separate from storefront stock and ERP writes.
const text=(v,max=150)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\u0000-\u001f]/.test(v)?v.trim():null
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e10?v:null
const month=v=>typeof v==='string'&&/^14\d{2}[-/](0[1-9]|1[0-2])$/.test(v)?v.replace('/','-'):null
const day=v=>typeof v==='string'&&/^14\d{2}[-/](0[1-9]|1[0-2])[-/](0[1-9]|[12]\d|3[01])$/.test(v)?v.replaceAll('-','/'):null
const work=v=>['1','2'].includes(String(v))?String(v):null
const period=v=>['1','2'].includes(String(v))?String(v):null
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v)?v:null
const nullable=(v,fn)=>v===null?null:fn(v)
const rows=(v,max,parse,key)=>{
 if(!Array.isArray(v)||v.length>max)throw Error('فهرست نامعتبر یا بیش از حد بزرگ است.')
 const seen=new Set()
 return v.map(raw=>{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('ردیف نامعتبر است.')
  const r=parse(raw);if(!r)throw Error('مشخصات یکی از ردیف‌ها معتبر نیست.')
  const k=key(r);if(seen.has(k))throw Error('ردیف تکراری وجود دارد.');seen.add(k);return r
 })
}
function tally(r,forecast=false){
 const workshop=work(r.workshop),stream=text(r.stream,80),sku=id(r.sku),name=text(r.name),m=month(r.month),unit=text(r.unit,30),quantity=nullable(r.quantity,num)
 if(!workshop||!stream||!sku||!name||!m||!unit||(!forecast&&quantity===null)||(r.quantity!==null&&quantity===null))return null
 return {workshop,stream,sku,name,month:m,unit,quantity}
}
export function validateProductionSnapshot(input){
 if(!input||input.schema!==1||input.company!=='saba'||!day(input.asOf))throw Error('شناسه یا تاریخ فایل صبا معتبر نیست.')
 const production=rows(input.production,2500,r=>tally(r),r=>[r.workshop,r.stream,r.sku,r.month,r.unit].join('|'))
 const forecasts=rows(input.forecasts??[],2500,r=>tally(r,true),r=>[r.workshop,r.stream,r.sku,r.month,r.unit].join('|'))
 const orders=rows(input.orders??[],3000,r=>{const p=period(r.period),i=id(r.id),d=day(r.date),w=work(r.workshop),sku=id(r.sku),name=text(r.name),q=num(r.quantity),unit=text(r.unit,30);return p&&i&&d&&w&&sku&&name&&q!==null&&unit?{period:p,id:i,date:d,workshop:w,sku,name,quantity:q,unit}:null},r=>r.period+'|'+r.id)
 const consumption=rows(input.consumption??[],5000,r=>{const p=period(r.period),o=id(r.orderId),i=id(r.documentId),sku=id(r.sku),name=text(r.name),q=num(r.quantity),unit=text(r.unit,30);return p&&o&&i&&sku&&name&&q!==null&&unit?{period:p,orderId:o,documentId:i,sku,name,quantity:q,unit}:null},r=>[r.period,r.orderId,r.documentId,r.sku].join('|'))
 const discrepancies=rows(input.discrepancies??[],1000,r=>{const workshop=work(r.workshop),sku=id(r.sku),name=text(r.name),unit=text(r.unit,30),bookQuantity=num(r.bookQuantity),expectedQuantity=nullable(r.expectedQuantity,num),orderId=nullable(r.orderId,id),note=text(r.note,500);return workshop&&sku&&name&&unit&&bookQuantity!==null&&(r.expectedQuantity===null||expectedQuantity!==null)&&(r.orderId===null||orderId)&&note?{workshop,sku,name,unit,bookQuantity,expectedQuantity,orderId,note}:null},r=>[r.workshop,r.sku,r.orderId??'unknown'].join('|'))
 if(!production.length)throw Error('هیچ رسید تولید قابل گزارش نیست.')
 return {schema:1,company:'saba',asOf:day(input.asOf),production,forecasts,orders,consumption,discrepancies}
}
export function summarizeProduction(rows){
 const by=new Map();for(const r of rows){const key=[r.workshop,r.stream,r.month,r.unit].join('|'),o=by.get(key)||{workshop:r.workshop,stream:r.stream,month:r.month,unit:r.unit,quantity:0,unknown:0};if(r.quantity===null)o.unknown++;else o.quantity+=r.quantity;by.set(key,o)}
 return [...by.values()].sort((a,b)=>a.workshop.localeCompare(b.workshop)||a.month.localeCompare(b.month)||a.stream.localeCompare(b.stream)||a.unit.localeCompare(b.unit))
}
export function mayReviewSaba(identity,role){return !identity?.admin&&identity?.status==='active'&&!!identity.user?.id&&role==='planning_manager'}
