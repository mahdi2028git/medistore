import {createHash} from 'node:crypto'
import {reportCatalog,parseOperatorReport} from './saba-operator-report.mjs'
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
 const catalog=reportCatalog(snapshot,[shop]),rows=[]
 for(const raw of body.rows){
  const c=catalog.products.find(p=>p.code===raw?.productCode)?.choices.find(c=>c.station===raw.station&&c.stage===raw.stage)
  if(!c||typeof raw.formulaKey!=='string')return null
  let formulaKey=''
  if(c.variants.length){if(!/^[a-f0-9]{24}$/.test(raw.formulaKey))return null;const v=c.variants.find(v=>opaque(snapshot,v)===raw.formulaKey);if(!v)return null;formulaKey=v.key}
  else if(raw.formulaKey!=='')return null
  rows.push({...raw,formulaKey})
 }
 return parseOperatorReport({...body,rows},{snapshot,today,closed,allowed:[shop]})
}
