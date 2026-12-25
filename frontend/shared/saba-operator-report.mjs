import {digits,solar,tehranToday} from './saba-survey.mjs'
import {officialCalendarKnown} from './saba-period.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
import {stations} from './saba-cutting.mjs'
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)
const sku=v=>typeof v==='string'&&/^\d{7}$/.test(v)
const positive=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000
const count=(v,m=1000000)=>Number.isSafeInteger(v)&&v>=0&&v<=m
const decimal=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000000&&Math.abs(v*1e6-Math.round(v*1e6))<1e-4
const units=new Set(['عدد','متر','سانتی متر','جفت','گرم','کیلوگرم','رول','بسته','ست'])
const stringQty=v=>typeof v==='string'&&/^\d{1,8}(?:\.\d{1,12})?$/.test(v)&&Number(v)>0&&Number(v)<=10000000
const maybe=n=>n===null||decimal(n)
export const wholeMaterialUnit=unit=>['عدد','جفت','بسته','ست','رول'].includes(unit)
const actualMaterial=(n,unit)=>n===null||(wholeMaterialUnit(unit)?count(n):decimal(n))
const name=v=>typeof v==='string'&&v.trim()&&v.length<=250
export const reportVersion='internal-report-v1'
export function selectedReportDay(value,today=tehranToday()){
 if(typeof today!=='string'||solar(today)!==today)return null
 if(value===undefined||value===null||value==='')return {date:today,today,mode:'today'}
 if(typeof value!=='string'||value.length>10)return null
 const date=solar(value);if(!date)return null
 return {date,today,mode:date===today?'today':date>today?'future':'past'}
}
export function workingReportDay(date,closed=[]){return typeof date==='string'&&solar(date)===date&&officialCalendarKnown(date.slice(0,7).replace('/','-'))&&!isPlanningHoliday(date)&&!closed.includes(date)}
export function validateBomSnapshot(x){
 if(x?.schema!==1||!name(x.sourceFile)||!/^[a-f0-9]{64}$/.test(x.sourceSha256)||!solar(x.sourceDate)||!Array.isArray(x.catalog)||x.catalog.length>2000||!x.catalog.length||!Array.isArray(x.variants)||!x.variants.length||x.variants.length>2000)return null
 const by=new Map()
 for(const c of x.catalog){if(!sku(c.code)||by.has(c.code)||!name(c.name)||!Number.isInteger(c.group)||Number(c.code.slice(0,3))!==c.group||c.active!==true||typeof c.unit!=='string')return null;by.set(c.code,c)}
 const seen=new Set()
 for(const f of x.variants){
  const p=by.get(f.productCode);if(!p||!name(f.formulaId)||!name(f.formulaCode)||!name(f.version)||f.key!==[f.productCode,f.formulaId,f.formulaCode,f.version].join('|')||seen.has(f.key)||f.outputUnit!==p.unit||!stringQty(f.outputQuantity)||!Array.isArray(f.materials)||!f.materials.length||f.materials.length>60)return null
  if(f.scope==='cut-station'){if(!stations.some(s=>s.cut&&s.code===f.station&&s.workshop===f.workshop))return null}else if(f.scope!=='whole-product'||f.workshop!==null||f.station!==null)return null
  seen.add(f.key);const materials=new Set()
  for(const m of f.materials){const c=by.get(m.code);if(!c||m.name!==c.name||m.unit!==c.unit||!units.has(m.unit)||!stringQty(m.quantity)||!positive(m.sourceRow)||materials.has(m.code))return null;materials.add(m.code)}
 }
 return x
}
const modeOf=(g,s,stage)=>{
 if(!s||!g)return null
 if(s.rollOnly)return ['cut','pack'].includes(stage)?stage:null
 if(stage!=='')return null
 if(s.cut)return 'cut'
 if(s.packing&&(s.workshop==='1'&&(/^302\d{4}$/.test(g.code)||g.code==='3030003')||[701,702].includes(g.group)))return 'work'
 return s.packing?'pack':'work'
}
const disposable=new Set([301,302,303,304,305,306,307,308,309,311,401,402,703])
export function eligibleDailyGood(g,s,stage){
 const mode=modeOf(g,s,stage);if(!mode||!g.active||g.unit!=='عدد')return false
 const n=g.group
 switch(s.code){case '11':return n>=201&&n<=218&&n!==203&&g.name.startsWith('برش');case '21':return n===250&&g.name.startsWith('برش');case '31':return n===203&&g.name.startsWith('برش');case '41':return ['3100001','3100002'].includes(g.code);case '12':case '13':return disposable.has(n);case '13-W2':return disposable.has(n)&&n!==302;case '22':return n===420;case '32':case '33':return [410,411,412,701,702].includes(n);default:return false}
}
const unitFor=(g,mode)=>mode!=='cut'&&[401,402].includes(g.group)?'ست':'عدد'
const ingredientKind=(snapshot,code)=>{const g=snapshot.catalog.find(c=>c.code===code)?.group;return (g>=201&&g<=218)||g===250||[301,302,303,304,305,306,307,308,309,310,311,401,402,410,411,412,420,701,702,703].includes(g)?'component':'material'}
export function variantsFor(snapshot,g,s,stage){
 const mode=modeOf(g,s,stage);if(!eligibleDailyGood(g,s,stage))return []
 return snapshot.variants.filter(f=>f.productCode===g.code&&f.outputUnit===g.unit&&(mode==='cut'?f.scope==='cut-station'&&f.station===s.code&&f.workshop===s.workshop:f.scope==='whole-product'))
}
function rational(s){const [a,b='']=s.split('.');return [BigInt(a+b),10n**BigInt(b.length)]}
// Compute from actual formula's original batch quantities, not rounded coefficients.
export function expectedQuantity(produced,batch,ingredient){
 if(!positive(produced)||!stringQty(batch)||!stringQty(ingredient))return null
 const [a,ad]=rational(batch),[b,bd]=rational(ingredient),scaled=BigInt(produced)*b*ad*1000000n,den=bd*a
 const rounded=(scaled+den/2n)/den
 if(rounded>10000000000000n)return null
 return Number(rounded)/1e6
}
export function isExtraConsumable(g){return !!g&&g.active===true&&g.group>=101&&g.group<=199&&sku(g.code)&&units.has(g.unit)}
export function reportCatalog(snapshot,allowed){
 const activeStations=stations.filter(s=>allowed.includes(s.workshop));const products=[]
 for(const g of snapshot.catalog){const choices=activeStations.flatMap(s=>(s.rollOnly?['cut','pack']:['']).filter(stage=>eligibleDailyGood(g,s,stage)).map(stage=>({station:s.code,stage,mode:modeOf(g,s,stage),unit:unitFor(g,modeOf(g,s,stage)),variants:variantsFor(snapshot,g,s,stage).map(f=>({key:f.key,formulaCode:f.formulaCode,version:f.version,outputUnit:f.outputUnit,outputQuantity:f.outputQuantity,scope:f.scope,materials:f.materials.map(({code,name,unit,quantity})=>({code,name,unit,quantity,kind:ingredientKind(snapshot,code)}))}))})));if(choices.length)products.push({code:g.code,name:g.name,choices})}
 return {stations:activeStations,products,consumables:allowed.length?snapshot.catalog.filter(isExtraConsumable).map(g=>({code:g.code,name:g.name,unit:g.unit})):[],sourceDate:snapshot.sourceDate}
}
export function parseOperatorReport(body,{today=tehranToday(),allowed=[],snapshot,closed=[],reviewStored=false}={}){
 if(!snapshot||!exact(body,['id','date','shop','power','rows'])||!uuid(body.id)||body.date!==today||solar(body.date)!==body.date||!allowed.includes(body.shop)||!workingReportDay(today,closed)||!count(body.power,1440)||!Array.isArray(body.rows)||!body.rows.length||body.rows.length>12)return null
 const wasteValue=v=>reviewStored?v:v??0
 const seen=new Set(),rows=[];for(const raw of body.rows){
  const rowKeys=['station','stage','productCode','quantity','formulaKey','materials','cutLengthMeters','cutLengths','cutUnknownNetMeters','cutUnknownWasteMeters'];if(raw&&Object.hasOwn(raw,'consumables'))rowKeys.push('consumables');const hasRoll=raw&&(Object.hasOwn(raw,'rollLengthMeters')||Object.hasOwn(raw,'rollCount'));if(hasRoll)rowKeys.push('rollLengthMeters','rollCount')
  if(!exact(raw,rowKeys)||!positive(raw.quantity)||!sku(raw.productCode)||!Array.isArray(raw.materials)||typeof raw.formulaKey!=='string')return null
  const s=stations.find(s=>s.workshop===body.shop&&s.code===raw.station),g=snapshot.catalog.find(g=>g.code===raw.productCode),mode=modeOf(g,s,raw.stage)
  if(!mode||!eligibleDailyGood(g,s,raw.stage))return null
  const key=[raw.station,raw.stage,raw.productCode].join('|');if(seen.has(key))return null;seen.add(key)
  const variants=variantsFor(snapshot,g,s,raw.stage),f=variants.find(x=>x.key===raw.formulaKey)
  if(variants.length&&!f||!variants.length&&raw.formulaKey!==''||!f&&raw.materials.length||f&&raw.materials.length!==f.materials.length)return null
  const materialRows=[]
  if(f){for(const m of f.materials){const matches=raw.materials.filter(x=>x?.code===m.code);if(matches.length!==1)return null;const a=matches[0];if(!exact(a,['code','net','waste'])||!actualMaterial(a.net,m.unit)||!actualMaterial(a.waste,m.unit))return null
   const expected=expectedQuantity(raw.quantity,f.outputQuantity,m.quantity);if(expected===null)return null
   const waste=wasteValue(a.waste);materialRows.push({code:m.code,name:m.name,unit:m.unit,kind:ingredientKind(snapshot,m.code),formulaQuantity:m.quantity,expected,net:a.net,waste,gross:a.net===null||waste===null?null:Math.round((a.net+waste)*1e6)/1e6,sourceRow:m.sourceRow})}}
  const extra=Object.hasOwn(raw,'consumables')?raw.consumables:[];if(!Array.isArray(extra)||extra.length>12)return null
  const consumed=[],materialSeen=new Set(materialRows.map(m=>m.code));for(const a of extra){if(!exact(a,['code','net','waste'])||materialSeen.has(a.code))return null;const item=snapshot.catalog.find(c=>c.code===a.code);if(!isExtraConsumable(item)||a.net===null||!actualMaterial(a.net,item.unit)||!actualMaterial(a.waste,item.unit)||!(a.net>0||a.waste>0))return null;materialSeen.add(a.code);const waste=wasteValue(a.waste);consumed.push({code:item.code,name:item.name,unit:item.unit,net:a.net,waste,gross:waste===null?null:Math.round((a.net+waste)*1e6)/1e6})}
  const row={station:s.code,stage:mode,productCode:g.code,productName:g.name,unit:unitFor(g,mode),good:raw.quantity,waste:null,rework:null,formula:f?{key:f.key,code:f.formulaCode,version:f.version,outputQuantity:f.outputQuantity,outputUnit:f.outputUnit,scope:f.scope}:null,materials:materialRows}
  if(mode==='cut'){
   if(f&&(raw.cutUnknownNetMeters!==null||raw.cutUnknownWasteMeters!==null)||!f&&(!maybe(raw.cutUnknownNetMeters)||!maybe(raw.cutUnknownWasteMeters)))return null
   if(hasRoll){
    if(body.shop!=='1'&&!reviewStored)return null
    // New reports record roll count/length, not editable table dimensions. Do not invent laid layers.
    if(raw.cutLengthMeters!==null||raw.cutLengths!==null||raw.rollCount!==null&&!positive(raw.rollCount)||raw.rollLengthMeters!==null&&(!decimal(raw.rollLengthMeters)||raw.rollLengthMeters<=0))return null
    const rollTotal=raw.rollLengthMeters===null||raw.rollCount===null?null:Math.round(raw.rollLengthMeters*raw.rollCount*1e6)/1e6;if(rollTotal!==null&&!decimal(rollTotal))return null
    Object.assign(row,{cutLengthMeters:null,cutLengths:null,layMeters:null,rollCount:raw.rollCount,rollLengthMeters:raw.rollLengthMeters,rollTotalMeters:rollTotal})
   }else if(body.shop==='2'&&raw.cutLengthMeters===null&&raw.cutLengths===null){
    // Workshop 2 records production and consumption without any roll or table dimensions.
    Object.assign(row,{cutLengthMeters:null,cutLengths:null,layMeters:null})
   }else{
    // Preserve the exact old report shape for immutable audit and pending retry.
    if(!decimal(raw.cutLengthMeters)||raw.cutLengthMeters<=0||!positive(raw.cutLengths))return null
    const lay=Math.round(raw.cutLengthMeters*raw.cutLengths*1e6)/1e6;if(!decimal(lay))return null
    Object.assign(row,{cutLengthMeters:raw.cutLengthMeters,cutLengths:raw.cutLengths,layMeters:lay})
   }
   if(!f){const waste=wasteValue(raw.cutUnknownWasteMeters);Object.assign(row,{materialCode:null,materialName:null,netFabricMeters:raw.cutUnknownNetMeters,wasteMeters:waste,consumedMeters:raw.cutUnknownNetMeters===null||waste===null?null:Math.round((raw.cutUnknownNetMeters+waste)*1e6)/1e6})}
   // Only a single metered input permits the legacy fabric summary. Never infer zero or combine distinct materials.
   const meter=materialRows.filter(m=>m.unit==='متر');if(meter.length===1)Object.assign(row,{materialCode:meter[0].code,materialName:meter[0].name,netFabricMeters:meter[0].net,wasteMeters:meter[0].waste,consumedMeters:meter[0].gross})
  }else if(hasRoll||raw.cutLengthMeters!==null||raw.cutLengths!==null||raw.cutUnknownNetMeters!==null||raw.cutUnknownWasteMeters!==null)return null
  if(consumed.length)row.consumables=consumed
  rows.push(row)
 }
 return {id:body.id,date:today,shop:Number(body.shop),power:body.power,shift:'کل روز',version:reportVersion,formulaSource:snapshot.sourceSha256,rows}
}
export const reportNumber=(v,integer=false)=>{const s=digits(String(v??'')).trim().replace(/٫/g,'.');if(!s||!(integer?/^\d+$/:/^\d+(?:\.\d{1,6})?$/.test(s)))return null;const n=Number(s);return (integer?count(n):decimal(n))?n:null}
export async function capabilityWorkshop(shop,token,env){
 if(!['1','2'].includes(shop)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null
 const expected=env?.['SABA_REPORT_KEY_'+shop+'_HASH'];if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))return null
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));let diff=0
 for(let i=0;i<32;i++)diff|=bytes[i]^parseInt(expected.slice(i*2,i*2+2),16)
 return diff===0?shop:null
}
