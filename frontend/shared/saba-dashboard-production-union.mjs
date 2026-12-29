import {dashboardReceiptStage} from './saba-dashboard-summary.mjs'
import {solar} from './saba-survey.mjs'

const validQty=n=>typeof n==='number'&&Number.isFinite(n)&&n>0
const k=r=>[r.date,r.code,r.unit,r.stage].join('|')
const orderKey=r=>[r.workshop,r.fiscal_period,r.order_id,r.product_code,r.center_code,r.display_unit].join('|')
const stageOf=(raw,unit)=>raw==='cut'?'cut':raw==='work'||raw==='intermediate'?'intermediate':raw==='pack'||raw==='packing'||raw==='finished'||raw==='set'?(unit==='ست'?'set':'finished'):null
const recognized=new Set(['cut','intermediate','finished','set'])
function add(map,r,today){
 if(!r.code||!r.unit||!recognized.has(r.stage)||solar(r.date)!==r.date||r.date>today||!validQty(r.quantity))return false
 const key=k(r),prev=map.get(key)
 if(prev)prev.quantity+=r.quantity
 else map.set(key,{...r})
 return true
}
// Read-only union of accounting orders/receipts and actual reviewed workshop reports.
// A linked receipt is not a second output. Accounting wins same-date collisions;
// a paper-only quantity is counted once, and operation-only evidence is not a product.
export function registeredProductionUnion({orders=[],receipts=[],paper=[],received=[],overrides=[],shop,today}){
 const accounting=new Map(),paperRows=new Map(),nativeRows=new Map(),orderMap=new Map(),linked=new Map(),byOverride=new Map(),badOverride=new Set()
 let partial=false
 for(const x of overrides){if(byOverride.has(x.id))badOverride.add(x.id);else byOverride.set(x.id,x)}
 for(const id of badOverride)byOverride.delete(id)
 for(const o of orders){if(String(o.workshop)!==shop)continue;const key=orderKey(o);if(orderMap.has(key)){partial=true;continue}orderMap.set(key,o)}
 for(const r of receipts){
  if(String(r.workshop)!==shop||!validQty(r.receipt_quantity))continue
  const key=orderKey(r),o=orderMap.get(key)
  if(o&&validQty(o.actual_production)){linked.set(key,(linked.get(key)??0)+r.receipt_quantity);continue}
  add(accounting,{date:r.receipt_date,code:r.product_code,name:r.product_name,unit:r.display_unit,stage:dashboardReceiptStage(shop,r.center_code,r.final_equivalent,r.display_unit),quantity:r.receipt_quantity},today)
 }
 for(const [key,o] of orderMap){
  if(!validQty(o.actual_production))continue
  const qty=linked.get(key)??o.actual_production,ref=byOverride.get(o.order_id)
  const date=ref&&ref.registeredDate===o.order_date&&ref.orderNumber===o.order_number&&ref.code===o.product_code&&ref.unit===o.display_unit&&ref.actual===o.actual_production?ref.paperDate:o.order_date
  const stage=dashboardReceiptStage(shop,o.center_code,o.final_equivalent,o.display_unit)
  if(linked.has(key)&&Math.abs(qty-o.actual_production)>0.000001)partial=true
  add(accounting,{date,code:o.product_code,name:o.product_name,unit:o.display_unit,stage,quantity:qty},today)
 }
 for(const p of paper){
  if(String(p.shop)!==shop||p.precision!=='day'||p.status!=='checked'||p.operationOnly)continue
  for(const x of p.rows??[]){
   if(!x.dailyConfirmed||x.operationOnly||x.sepidarStatus==='registered')continue
   const stage=stageOf(x.stage??p.stage,x.unit)
   add(paperRows,{date:p.date,code:x.code,name:x.name,unit:x.unit,stage,quantity:x.quantity},today)
  }
 }
 for(const p of received){
  if(String(p.shop??shop)!==shop||!['approved','registered'].includes(p.status))continue
  for(const x of p.rows??[]){
   const stage=stageOf(x.stage,x.unit)
   add(nativeRows,{date:p.date,code:x.code,name:x.name,unit:x.unit,stage,quantity:x.quantity},today)
  }
 }
 const combined=new Map(accounting)
 for(const source of [paperRows,nativeRows])for(const [key,r] of source){
  if(combined.has(key)){if(Math.abs(combined.get(key).quantity-r.quantity)>0.000001)partial=true;continue}
  combined.set(key,r)
 }
 return {rows:[...combined.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code)),partial}
}
export function registeredProductTotals(rows,month=null){
 const groups=new Map()
 for(const r of rows??[]){
  if(month&&r.date.slice(0,7)!==month)continue
  const key=[r.code,r.unit,r.stage].join('|'),old=groups.get(key)??{code:r.code,name:String(r.name||r.code).trim(),unit:r.unit,stage:r.stage,total:0,days:new Set()}
  old.total+=r.quantity;old.days.add(r.date);groups.set(key,old)
 }
 return [...groups.values()].map(({days,...r})=>({...r,recordedDays:days.size})).sort((a,b)=>a.stage.localeCompare(b.stage)||a.unit.localeCompare(b.unit)||b.total-a.total||a.code.localeCompare(b.code))
}
