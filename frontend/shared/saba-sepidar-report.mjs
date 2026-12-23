// Private formula snapshots are imported by an active planning manager; no business data in source.
const sku=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(v)
const pairs={'11':'1','21':'2','31':'2','41':'2'}
const int=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000
const meters=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000000&&Math.abs(v*1000-Math.round(v*1000))<1e-5
const round=n=>Math.round(n*1e9)/1e9
const text=v=>typeof v==='string'&&v.length>0&&v.length<=80
export function normalizeFormulaSnapshot(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>2000)throw Error('فایل فرمول معتبر نیست.')
 const seen=new Set()
 return raw.map(r=>{
  if(!r||pairs[r.station]!==r.shop||!sku(r.productCode)||!sku(r.materialCode)||!text(r.formulaCode)||!text(r.version)||!text(r.formulaId)||!Number.isFinite(r.baseQty)||r.baseQty<=0||!Number.isFinite(r.materialQty)||r.materialQty<=0||r.materialQty/r.baseQty>10000000)throw Error('فرمول نامعتبر است.')
  const id=[r.shop,r.station,r.productCode,r.materialCode,r.formulaId,r.version].join('|')
  if(seen.has(id))throw Error('فرمول تکراری است.')
  seen.add(id);return {shop:r.shop,station:r.station,productCode:r.productCode,materialCode:r.materialCode,formulaCode:r.formulaCode,version:r.version,formulaId:r.formulaId,baseQty:r.baseQty,materialQty:r.materialQty,metersPerUnit:r.materialQty/r.baseQty}
 })
}
export function normalizeSimpleCut(raw){
 if(pairs[raw.station]!==raw.workshop||!['عدد','قطعه'].includes(raw.unit)||!int(raw.deliveredCount)||!meters(raw.netFabricMeters)||!meters(raw.wasteMeters)||!meters(raw.cutLengthMeters)||raw.cutLengthMeters<=0||!int(raw.cutLengths)||raw.cutLengths<=0)return null
 const gross=round(raw.netFabricMeters+raw.wasteMeters),lay=round(raw.cutLengthMeters*raw.cutLengths)
 if(gross>10000000||lay>10000000)return null
 return {cutBalanceVersion:3,deliveredCount:raw.deliveredCount,netFabricMeters:raw.netFabricMeters,wasteMeters:raw.wasteMeters,consumedMeters:gross,cutLengthMeters:raw.cutLengthMeters,cutLengths:raw.cutLengths,layMeters:lay}
}
export function reconcileSimpleCut(row,formulas){
 const candidates=formulas.filter(f=>f.shop===row.workshop&&f.station===row.station&&f.productCode===row.productCode)
 const materials=[...new Set(candidates.map(f=>f.materialCode))]
 const materialCode=row.materialCode|| (materials.length===1?materials[0]:null)
 const options=candidates.filter(f=>f.materialCode===materialCode)
 const ratios=[...new Set(options.map(f=>f.metersPerUnit))]
 const layDifferenceMeters=round(row.layMeters-row.consumedMeters)
 if(ratios.length!==1)return {materialCode,formulaStatus:ratios.length>1?'ambiguous':'unavailable',expectedNetMeters:null,materialEquivalent:null,actualVsStandardMeters:null,formulaReferences:[],layDifferenceMeters}
 const standard=ratios[0],expectedNetMeters=round(standard*row.deliveredCount)
 return {materialCode,formulaStatus:'matched',expectedNetMeters,materialEquivalent:round(row.consumedMeters/standard),actualVsStandardMeters:round(row.netFabricMeters-expectedNetMeters),formulaReferences:options.map(f=>({code:f.formulaCode,id:f.formulaId,version:f.version})),layDifferenceMeters}
}
export function formulaProductChoices(formulas,allowed){
 const choices=new Map()
 for(const f of formulas){if(!allowed.includes(f.shop))continue;const key=[f.shop,f.station,f.productCode].join('|'),v=choices.get(key)||{workshop:f.shop,station:f.station,productCode:f.productCode,materials:[]};if(!v.materials.includes(f.materialCode))v.materials.push(f.materialCode);choices.set(key,v)}
 return [...choices.values()]
}
export function operatorRow(row,manager){
 if(manager)return row
 const {formulaReferences,expectedNetMeters,materialEquivalent,actualVsStandardMeters,layDifferenceMeters,rollPieceStandardMeters,quantityBalance,rollYield,...simple}=row
 return simple
}
