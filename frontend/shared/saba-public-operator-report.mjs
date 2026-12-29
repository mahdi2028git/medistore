import {createHash} from 'node:crypto'
import {reportCatalog,parseOperatorReport,eligibleDailyGood,variantsFor,expectedQuantity,wholeMaterialUnit} from './saba-operator-report.mjs'
import {stations} from './saba-cutting.mjs'
const stationNames={'11':'برش البسه یک‌بار مصرف','12':'چرخ‌کاری البسه','13':'دوخت و بسته‌بندی البسه','13-W2':'دوخت و بسته‌بندی یک‌بار مصرف','21':'برش کیف','22':'دوخت و بسته‌بندی کیف','31':'برش و گلدوزی','32':'دوخت و دکمه','33':'اتو و بسته‌بندی','41':'رول ملحفه'}
const opaque=(snapshot,v)=>createHash('sha256').update(snapshot.sourceSha256+'|'+v.key).digest('hex').slice(0,24)
export function publicOperatorCatalog(snapshot,shop){
 if(!['1','2'].includes(shop))return {stations:[],products:[],consumables:[]}
 const src=reportCatalog(snapshot,[shop])
 return {stations:src.stations.map(s=>({code:s.code,name:stationNames[s.code],rollOnly:s.rollOnly===true})),
 products:src.products.map(p=>({code:p.code,name:p.name,choices:p.choices.map(c=>({station:c.station,stage:c.stage,mode:c.mode,unit:c.unit,variants:c.variants.map((v,i)=>({key:opaque(snapshot,v),label:'گزینه '+(i+1),materials:v.materials.map(m=>({code:m.code,name:m.name,unit:m.unit}))}))}))})),
 consumables:src.consumables.map(m=>({code:m.code,name:m.name,unit:m.unit}))}
}
// Resolve opaque option numbers server-side. The client cannot choose formula IDs or alter quantities.
export function parsePublicOperatorReport(body,{snapshot,shop,today,closed}){
 if(!body||body.shop!==shop||!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>12)return null
 const rows=[]
 for(const raw of body.rows){
  const station=stations.find(s=>s.workshop===shop&&s.code===raw?.station),good=snapshot.catalog.find(p=>p.code===raw?.productCode)
  if(!eligibleDailyGood(good,station,raw?.stage)||typeof raw.formulaKey!=='string')return null
  const variants=variantsFor(snapshot,good,station,raw.stage)
  let formulaKey=''
  if(variants.length){if(!/^[a-f0-9]{24}$/.test(raw.formulaKey))return null;const v=variants.find(v=>opaque(snapshot,v)===raw.formulaKey);if(!v)return null;formulaKey=v.key}
  else if(raw.formulaKey!=='')return null
  rows.push({...raw,formulaKey})
 }
 return parseOperatorReport({...body,rows},{snapshot,today,closed,allowed:[shop]})
}

// A proposal is not an actual consumption record. Expose quantities for the
// selected goods only, never the private formula ID, coefficients or whole BOM.
export function publicConsumptionProposal(body,{snapshot,shop}){
 if(!body||Object.keys(body).sort().join('|')!=='rows|shop'||body.shop!==shop||!['1','2'].includes(shop)||!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>12)return null
 const seen=new Set(),results=[]
 for(const [index,row] of body.rows.entries()){
  if(!row||Object.keys(row).sort().join('|')!=='formulaKey|productCode|quantity|stage|station'||!Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>1000000||typeof row.formulaKey!=='string')return null
  const station=stations.find(s=>s.workshop===shop&&s.code===row.station),good=snapshot.catalog.find(p=>p.code===row.productCode)
  if(!eligibleDailyGood(good,station,row.stage))return null
  const unique=[row.station,row.stage,row.productCode].join('|');if(seen.has(unique))return null;seen.add(unique)
  const variants=variantsFor(snapshot,good,station,row.stage),v=variants.find(v=>opaque(snapshot,v)===row.formulaKey)
  if(variants.length&&!v||!variants.length&&row.formulaKey!=='')return null
  const materials=[]
  for(const m of v?.materials||[]){
   const expected=expectedQuantity(row.quantity,v.outputQuantity,m.quantity)
   if(expected===null)return null
   const proposed=wholeMaterialUnit(m.unit)?Math.ceil(expected):expected
   // Whole pieces are rounded up for a potential partial package. The
   // operator must explicitly confirm the actual quantity before recording.
   materials.push({code:m.code,quantity:proposed})
  }
  results.push({index,materials})
 }
 return {suggestions:results}
}
