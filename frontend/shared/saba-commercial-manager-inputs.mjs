import {digits,solar} from './saba-survey.mjs'
import {validatePlanningContext} from './saba-commercial-capacity.mjs'
const unitSet=new Set(['عدد','ست','قطعه','برش','متر','سانتی متر','گرم','کیلوگرم','جفت','بسته','رول'])
const text=v=>digits(String(v??'')).trim().replace(/ي/g,'ی').replace(/ك/g,'ک')
const num=(v,whole=false)=>{const s=text(v).replace(/٫/g,'.');if(!s||!(whole?/^\d+$/:/^\d+(?:\.\d{1,6})?$/.test(s)))return null;const n=Number(s);return Number.isFinite(n)&&n>=0&&n<=1e9&&(!whole||Number.isSafeInteger(n))?n:null}
// Use only approved saleable products as demand. Manager may add a cut
// reserve product; recursive dependencies come from selected exact BOM.
export const inputKey=(warehouse,code,unit)=>[warehouse,code,unit].join('|')
export function readWarehouseRows(rows){
 const header=row=>{if(!Array.isArray(row))return false;const h=row.map(text);return h.length===4&&['warehouse','انبار'].includes(h[0])&&['code','کد کالا'].includes(h[1])&&['unit','واحد'].includes(h[2])&&['free','موجودی آزاد'].includes(h[3])}
 if(!Array.isArray(rows)||!rows.length)return {ok:false,reason:'invalid-stock-file'}
 // read-excel-file v9 returns workbook sheets with .data, not bare rows.
 // Exactly one explicit four-column sheet is accepted; never merge tabs blindly.
 if(!Array.isArray(rows[0])){const sheets=rows.filter(s=>Array.isArray(s?.data)&&header(s.data[0]));if(sheets.length!==1)return {ok:false,reason:'stock-header-required'};rows=sheets[0].data}
 if(rows.length>3001||!header(rows[0]))return {ok:false,reason:'stock-header-required'}
 const result=[],keys=new Set()
 for(const row of rows.slice(1)){
  if(!Array.isArray(row))return {ok:false,reason:'stock-row-invalid'}
  if(row.every(v=>text(v)===''))continue
  if(row.length!==4)return {ok:false,reason:'stock-four-columns'}
  const [warehouse,code,unit,value]=row.map(text),free=num(value,!['متر','سانتی متر','گرم','کیلوگرم'].includes(unit))
  if(!warehouse||warehouse.length>160||warehouse.includes('|')||!/^\d{7}$/.test(code)||!unitSet.has(unit)||free===null)return {ok:false,reason:'stock-value-invalid',row:result.length+2}
  const k=inputKey(warehouse,code,unit);if(keys.has(k))return {ok:false,reason:'duplicate-stock-row',row:result.length+2}
  keys.add(k);result.push({warehouse,code,unit,free})
 }
 return result.length?{ok:true,rows:result}:{ok:false,reason:'stock-empty'}
}
export function csvOrSheetPaste(input){
 if(typeof input!=='string'||input.length>500000)return null
 const delimiter=input.includes('\t')?'\t':',';const rows=[];let row=[],cell='',quote=false
 for(let i=0;i<input.length;i++){let c=input[i];if(c==='"'){if(quote&&input[i+1]==='"'){cell+='"';i++}else if(quote||cell==='')quote=!quote;else return null;continue}if(!quote&&(c===delimiter||c==='\n')){row.push(cell);cell='';if(c==='\n'){rows.push(row);row=[]}continue}if(c==='\r'&&!quote)continue;cell+=c}
 if(quote)return null;row.push(cell);rows.push(row);if(rows[0]?.[0]?.charCodeAt(0)===65279)rows[0][0]=rows[0][0].slice(1);return rows
}
export function requiredRecipeCodes(source,choices,extra=[]){
 const needed=new Set([...(source?.orders||[]).map(r=>r.code),...(source?.candidates||[]).map(r=>r.code),...extra])
 const out=[];for(const c of needed){const g=source?.goods?.find(x=>x.code===c),choice=choices.find(x=>x.code===c),f=g?.variants.find(x=>x.key===choice?.formulaKey)
  out.push({code:c,good:g??null,variant:f??null})
  if(f)for(const m of f.materials){const mg=source.goods.find(x=>x.code===m.code);if(mg?.variants.length)needed.add(m.code)}
 }
 return out
}
export function stockRequirements(source,routeRows,extra=[]){
 const required=new Map()
 for(const {good,variant,code} of requiredRecipeCodes(source,routeRows,extra)){
  if(!good)continue;const route=routeRows.find(r=>r.code===code)
  if(route?.warehouse){const k=inputKey(route.warehouse,code,good.unit);required.set(k,{warehouse:route.warehouse,code,unit:good.unit,name:good.name})}
  if(variant)for(const m of variant.materials){const warehouse=route?.materials?.find(x=>x.code===m.code)?.warehouse;if(!warehouse)continue;const k=inputKey(warehouse,m.code,m.unit);required.set(k,{warehouse,code:m.code,unit:m.unit,name:m.name})}
 }
 return [...required.values()]
}
// Manager must explicitly provide free stock, route, rate, cumulative
// satisfaction, source labels and confirmation. Never prefill free with a
// historical balance. Unknown blanks remain invalid; explicit zero is valid.
export function makeManagerContext(source,draft){
 const fail=reason=>({ok:false,reason})
 if(!source||source.shop!==draft.shop||source.asOf!==draft.asOf||draft.confirmed!==true||!Array.isArray(draft.routes)||!Array.isArray(draft.stock)||!Array.isArray(draft.fulfilled)||!Array.isArray(draft.closed)||!Array.isArray(draft.extraCuts))return fail('manager-confirmation-required')
 const extraProducts=draft.extraProducts??[];if(!Array.isArray(extraProducts)||extraProducts.some(code=>!(source.finalProducts||[]).some(p=>p.code===code&&p.hasFormula)))return fail('final-product-invalid')
 const extras=[...draft.extraCuts,...extraProducts],required=requiredRecipeCodes(source,draft.routes,extras),recipes=[],buffer=[]
 for(const item of required){
  const route=draft.routes.find(x=>x.code===item.code),g=item.good,f=item.variant
  if(!route||!g||!f||!text(route.warehouse)||!text(route.resource))return fail('route-required:'+item.code)
  const min=num(route.minimum,true),max=num(route.maximum,true),target=num(route.dailyTarget,true)
  if(min===null||max===null||target===null||min<=0||min>target||target>max)return fail('rate-required:'+item.code)
  const workerText=text(route.workerDailyRate),workerDailyRate=workerText?num(workerText,true):null
  if(workerText&&(workerDailyRate===null||workerDailyRate<=0||workerDailyRate>max))return fail('worker-rate-invalid:'+item.code)
  const materials=[]
  for(const m of f.materials){const chosen=route.materials?.find(x=>x.code===m.code),materialRoute=draft.routes.find(x=>x.code===m.code&&required.some(q=>q.code===m.code));if(!text(chosen?.warehouse)||materialRoute&&text(chosen.warehouse)!==text(materialRoute.warehouse))return fail('material-warehouse-required:'+m.code);materials.push({code:m.code,unit:m.unit,quantity:m.quantity,warehouse:text(chosen.warehouse),...(typeof m.name==='string'&&m.name.length<=250&&!m.name.includes('|')?{name:m.name}:{})})}
  recipes.push({warehouse:text(route.warehouse),code:g.code,name:g.name,unit:g.unit,output:f.output,formulaKey:f.key,resource:text(route.resource),minimum:min,maximum:max,dailyTarget:target,stage:f.stage,materials,...(workerDailyRate===null?{}:{workerDailyRate})})
  if(f.stage==='برش'){const q=num(route.buffer,true);if(q===null)return fail('buffer-required:'+g.code);buffer.push({warehouse:text(route.warehouse),code:g.code,unit:g.unit,quantity:q})}
 }
 const stock=[]
 for(const v of draft.stock){const free=num(v.free,!['متر','سانتی متر','گرم','کیلوگرم'].includes(v.unit));if(!text(v.warehouse)||!/^\d{7}$/.test(text(v.code))||!unitSet.has(text(v.unit))||free===null)return fail('stock-required:'+v.code);stock.push({warehouse:text(v.warehouse),code:text(v.code),unit:text(v.unit),free})}
 const ks=new Set(stock.map(x=>inputKey(x.warehouse,x.code,x.unit)));if(ks.size!==stock.length)return fail('duplicate-stock-row')
 for(const x of stockRequirements(source,draft.routes,extras)){if(!ks.has(inputKey(x.warehouse,x.code,x.unit)))return fail('stock-required:'+x.code)}
 const fulfilled=[]
 for(const o of source.orders){const found=draft.fulfilled.find(x=>x.id===o.id),quantity=num(found?.quantity,true);if(quantity===null||quantity>o.quantity)return fail('fulfillment-required:'+o.code);fulfilled.push({id:o.id,quantity})}
 const c={shop:source.shop,asOf:source.asOf,stockAsOf:source.asOf,actualAsOf:source.asOf,coverageConfirmed:true,stockConfirmed:true,bomConfirmed:true,capacityConfirmed:true,fulfillmentConfirmed:true,stockSource:text(draft.stockSource),bomSource:source.bomSource,capacitySource:text(draft.capacitySource),fulfillmentSource:text(draft.fulfillmentSource),stock,recipes,buffer,fulfilled,capacityProducts:(source.finalProducts||[]).filter(p=>recipes.some(r=>r.code===p.code&&r.unit===p.unit&&r.stage!=='برش')).map(p=>({code:p.code,unit:p.unit})),closed:draft.closed.map(text)}
 if(!validatePlanningContext(c,{shop:source.shop,asOf:source.asOf}))return fail('invalid-confirmed-input')
 return {ok:true,context:c}
}
