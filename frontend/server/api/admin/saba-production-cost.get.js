import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
import {sabaGoods} from '../../utils/saba-goods.js'
import {plannerCatalog,productionCodeForCatalogId} from '../../saba/planner-catalog.mjs'
import {outerPackFor} from '../../utils/catalog-outer-pack.mjs'
import {readHourlyEvidence} from '../../utils/saba-hourly-capacity.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {grossBom,scenarioQuantity} from '../../../shared/saba-production-cost.mjs'
// Private historical scenario inputs only, not public prices, purchasing quotes,
// current valuation, nor a persistent cost/inventory update. Exact source records
// verified against the user's Saba half-2 1405 warehouse receipt export and Kardex.
const rates=Object.freeze({
 '1010001':{rate:366390,average:348334.727075,date:'1405/07/23',source:'رسید خرید داخلی ۲۲ و ۲۳ · aghlam_405_2.xls'},
 '1050002':{rate:19994.6681,average:20036.352297,date:'1405/08/09',source:'رسید خرید داخلی ۵۰ · aghlam_405_2.xls'},
 '1050005':{rate:276276.275723,average:276276.275723,date:'1405/10/02',source:'فی متوسط کاردکس؛ فاکتور خرید جدید در دسترس نبود'}
})
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 const scope=await requireInternalProduction(event)
 if(!scope.manager)fail(403,'دسترسی مدیر تولید لازم است.')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات تولید در دسترس نیست.')
 const raw=await readPlannerGoods(db)
 const publicByCode=new Map(registrationSeed.filter(r=>r.registration_status==='approved').map(r=>[productionCodeForCatalogId(r.id),r]).filter(([code])=>code))
 const profiles=await db.prepare("SELECT product_id,payload FROM catalog_product_profiles").all()
 const byId=new Map((profiles.results||[]).map(r=>[r.product_id,r.payload]))
 const products=plannerCatalog(raw,sabaGoods,registrationSeed).filter(g=>g.active&&g.kind==='محصول تولیدی'&&['1','2'].includes(String(g.shop))).map(g=>{
  const publicModel=publicByCode.get(g.code)
  let pack=null
  if(publicModel){let profile={};try{profile=JSON.parse(byId.get(publicModel.id)||'{}')}catch{}
   pack=outerPackFor({id:publicModel.id,name:publicModel.name,unit:g.basis,profile}).count}
  return {code:g.code,name:g.name,shop:String(g.shop),unit:g.basis,pack}
 })
 const q=getQuery(event)
 if(q.code===undefined)return {products}
 if(typeof q.code!=='string')fail(400,'کد کالا معتبر نیست.')
 const product=products.find(g=>g.code===q.code)
 if(!product)fail(404,'کالای تولیدی مجاز یافت نشد.')
 const quantity=scenarioQuantity(q.quantity,q.mode,product.pack)
 if(quantity===null)fail(400,'تعداد یا بسته معتبر لازم است؛ سقف شبیه‌سازی یک میلیون واحد است.')
 let bom=null;try{bom=JSON.parse((await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first())?.payload||'null')}catch{}
 const gross=grossBom(bom,product,quantity)
 let evidence=null;try{evidence=await readHourlyEvidence(db,{shop:product.shop,month:tehranToday().slice(0,7),code:product.code,unit:product.unit,stage:'finished'})}catch{}
 const costRates=Object.fromEntries(gross.materials.filter(m=>rates[m.code]).map(m=>[m.code,{...rates[m.code],unit:m.unit}]))
 // These input rates may be older than today's procurement prices. Kardex average
 // reflects priced quantity that may differ from physical quantity.
 const historicalFinished=product.code==='3010002'?{rate:634413.108,date:'1405/08/19',source:'رسید تولید ۱۱۹، ۲۲۵۰ عدد · aghlam_405_2.xls'}:null
 return {product,quantity,gross,evidence:evidence?{summary:evidence.summary,matched:evidence.matched}:null,costRates,historicalFinished,asOf:tehranToday(),simulationOnly:true}
})
