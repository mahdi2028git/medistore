import {storefrontMonthDemand} from '../../utils/saba-storefront-demand.mjs'
import {mappedCustomerDemand} from '../../utils/saba-customer-commercial-mapping.mjs'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {requireSabaPlanningManager as requireCatalogAdmin} from '../../utils/saba-internal-access.js'
import {solar,tehranToday,monthDates} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const requestKey=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const date=v=>typeof v==='string'&&solar(v)===v
const code=v=>typeof v==='string'&&/^\d{7}$/.test(v)
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=3000
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
// Private catalogue of exact formula choices, never a public stock endpoint.
// The BOM and optional warehouse reference snapshots are bounded single rows.
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer');const access=await requireCatalogAdmin(event)
 const q=getQuery(event),shop=q.workshop,month=q.month
 if(!['1','2'].includes(shop)||typeof month!=='string'||month.length!==7||!date(month+'/01'))fail(400,'ماه یا کارگاه نامعتبر.')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 const last=monthDates(month+'/01').at(-1)
 const {results}=await db.prepare("SELECT request_id,line_number,product_code,product_name,unit,quantity,due_date FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=? ORDER BY due_date LIMIT 1001").bind(shop,last).all()
 if(!results||results.length>1000)fail(409,'سفارش‌های باز نیازمند بستن و تخصیص‌اند.')
 const orders=results.map(r=>({id:r.request_id+':'+r.line_number,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date}))
 let candidates=[]
 if(q.pendingId!==undefined){if(!access.admin)fail(403,'دسترسی سفارش مشتری لازم است.');const revision=Number(q.pendingRevision),today=tehranToday(),due=typeof q.pendingDue==='string'?solar(q.pendingDue):null;if(typeof q.pendingId!=='string'||!requestKey.test(q.pendingId)||!Number.isSafeInteger(revision)||revision<1||!due||due<today||!due.startsWith(month+'/'))fail(400,'درخواست مبنای ظرفیت معتبر نیست.');const pending=await db.prepare('SELECT status,revision,payload FROM saba_customer_order_requests_v1 WHERE request_id=?').bind(q.pendingId).first();if(!pending||pending.status!=='pending'||pending.revision!==revision)fail(409,'سفارش تغییر کرده؛ دوباره بررسی کنید.');const mapped=await mappedCustomerDemand(db,JSON.parse(pending.payload),due,today,false);if(!mapped)fail(422,'کالاهای درخواست نیازمند تطبیق دقیق‌اند.');candidates=mapped.filter(x=>x.shop===shop).map(l=>({code:l.code,name:l.name,unit:l.unit,quantity:l.quantity,dueDate:l.dueDate}))}
 const storefront=await storefrontMonthDemand(db,shop,month,[]).catch(()=>({known:false,lines:[]}))
 if(storefront.known)candidates.push(...storefront.lines.map(l=>({code:l.code,name:l.name,unit:l.unit,quantity:l.quantity,dueDate:last,source:'storefront-proposal'})))
 let bom;try{const row=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first();bom=JSON.parse(row?.payload||'null')}catch{}
 if(!bom||bom.schema!==1||!/^[a-f0-9]{64}$/.test(bom.sourceSha256)||!Array.isArray(bom.catalog)||bom.catalog.length>2000||!Array.isArray(bom.variants)||bom.variants.length>2000)fail(503,'فرمول ساخت خصوصی هنوز آماده نیست.')
 const catalog=new Map(bom.catalog.filter(g=>code(g.code)&&g.active===true).map(g=>[g.code,g]))
 const variants=bom.variants.filter(f=>catalog.has(f.productCode)&&(f.scope==='whole-product'||f.scope==='cut-station'&&f.workshop===shop)&&Array.isArray(f.materials)&&f.materials.length<=60&&f.materials.every(m=>catalog.has(m.code)&&finite(Number(m.quantity))&&Number(m.quantity)>0)&&finite(Number(f.outputQuantity))&&Number(f.outputQuantity)>0)
 let finalProducts=[]
 try{const raw=await readPlannerGoods(db),saleable=new Set(raw.filter(g=>g.saleable===true||g.saleable===1).map(g=>String(g.code)));finalProducts=plannerCatalog(raw,sabaGoods,registrationSeed).filter(g=>g.active&&g.kind==='محصول تولیدی'&&String(g.shop)===shop&&saleable.has(g.code)).map(g=>({code:g.code,name:g.name,unit:g.basis,hasFormula:variants.some(f=>f.productCode===g.code&&f.scope==='whole-product')}))}catch{}
 const queue=[...new Set([...orders.map(o=>o.code),...candidates.map(o=>o.code),...finalProducts.map(g=>g.code),...variants.filter(f=>f.scope==='cut-station').map(f=>f.productCode)])],relevant=new Set(queue)
 for(let i=0;i<queue.length;i++)for(const f of variants.filter(x=>x.productCode===queue[i]))for(const m of f.materials)if(!relevant.has(m.code)){relevant.add(m.code);queue.push(m.code)}
 const goods=[...relevant].map(c=>{
  const g=catalog.get(c);if(!g)return {code:c,name:[...orders,...candidates].find(o=>o.code===c)?.name||c,unit:[...orders,...candidates].find(o=>o.code===c)?.unit||null,variants:[]}
  const unit=[...orders,...candidates].find(o=>o.code===c)?.unit||finalProducts.find(g=>g.code===c)?.unit||(/^40[12]/.test(c)&&g.unit==='عدد'?'ست':g.unit)
  return {code:c,name:g.name,unit,variants:variants.filter(f=>f.productCode===c).map(f=>({key:f.key,label:f.formulaCode+' · '+f.version,output:Number(f.outputQuantity),stage:f.scope==='cut-station'?'برش':unit==='ست'?'ست':shop==='1'?'محصول نیمه‌ساخته':'محصول تکی',materials:f.materials.map(m=>({code:m.code,name:m.name,unit:m.unit,quantity:Number(m.quantity)}))}))}
 })
 let reference=null
 try{const row=await db.prepare('SELECT payload FROM saba_commercial_stock_reference_v1 WHERE id=1').first();const v=JSON.parse(row?.payload||'null')
  if(v?.schema===1&&typeof v.source==='string'&&typeof v.through==='string'&&Array.isArray(v.rows)&&v.rows.length<=3000){reference={source:v.source,through:v.through,asOf:v.asOf??null,reconciliation:v.reconciliation&&['warehouseSkuUnit','matched','disagreed','kardexOnly'].every(k=>count(v.reconciliation[k]))?Object.fromEntries(['warehouseSkuUnit','matched','disagreed','kardexOnly'].map(k=>[k,v.reconciliation[k]])):null,rows:v.rows.filter(r=>relevant.has(r.code)&&typeof r.warehouse==='string'&&typeof r.unit==='string'&&finite(r.balance)).map(r=>({warehouse:r.warehouse,warehouseName:r.warehouseName??r.warehouse,code:r.code,unit:r.unit,balance:r.balance,reconciled:r.reconciled===true}))}}
 }catch{}
 return {shop,month,asOf:tehranToday(),orders,candidates,goods,finalProducts,bomSource:bom.sourceSha256,bomFile:bom.sourceFile,reference}
})
