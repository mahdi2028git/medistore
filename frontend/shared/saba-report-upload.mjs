import {normalizeProductName,rankProducts} from './product-name-search.mjs'
import {solar,tehranToday,digits} from './saba-survey.mjs'

const label=v=>normalizeProductName(v).replace(/\s+/gu,'')
const str=(v,max=250)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
const unitOf=v=>({عدد:'عدد',ست:'ست',متر:'متر',قطعه:'قطعه',جفت:'جفت',برش:'برش',گرم:'گرم',کیلوگرم:'کیلوگرم','سانتیمتر':'سانتی متر'}[label(v)]??null)
export const reportQty=v=>{
 const s=digits(String(v??'')).trim().replace(/٬/g,'').replace(/٫/g,'.')
 if(!/^\d+(?:\.\d{1,6})?$/.test(s))return null
 const n=Number(s);return n>0&&n<=1e7&&Number.isFinite(n)?n:null
}
const stageOf=v=>({cut:'cut',برش:'cut',work:'work',دوخت:'work',نیمهساخته:'work',pack:'pack',بستهبندی:'pack',تولیدنهایی:'pack'}[label(v)]??null)
const shopOf=v=>({1:'1',2:'2',کارگاه1:'1',کارگاه2:'2'}[label(v)]??null)
export function parseReportComparison(b,today=tehranToday()){
 if(!b||typeof b!=='object'||!['1','2'].includes(b.shop)||!['cut','work','pack'].includes(b.stage)||!str(b.date,10)||solar(b.date)!==b.date||b.date>today||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>40)return null
 const rows=[]
 for(const r of b.rows){
  const name=typeof r.name==='string'?r.name.trim():'',code=digits(String(r.code??'')).trim(),quantity=reportQty(r.quantity),unit=unitOf(r.unit)
  if((!name&&!code)||name.length>250||code&&!/^\d{7}$/.test(code)||!quantity||!unit||['عدد','ست','قطعه','جفت','برش'].includes(unit)&&!Number.isInteger(quantity))return null
  rows.push({name,code:code||null,quantity,unit})
 }
 return {date:b.date,shop:b.shop,stage:b.stage,rows}
}
const columns={name:['نام کالا','نام محصول','شرح کالا','عنوان کالا','عنوان محصول','name','product_name','description'],code:['کد کالا','کد محصول','code','product_code'],quantity:['تعداد','مقدار','مقدار واقعی تولید','تعداد تولید','quantity','qty'],unit:['واحد','واحد کالا','واحد اصلی','unit'],date:['تاریخ','date'],shop:['کارگاه','shop','workshop'],stage:['مرحله','stage']}
const aliases=Object.fromEntries(Object.entries(columns).map(([k,v])=>[k,v.map(label)]))
export function reportSheetRows(rows){
 if(!Array.isArray(rows)||rows.length>300)return null
 const index=rows.findIndex((r,i)=>i<20&&Array.isArray(r)&&['quantity','unit'].every(k=>r.some(v=>aliases[k].includes(label(v))))&&r.some(v=>[...aliases.name,...aliases.code].includes(label(v))))
 if(index<0)return null
 const fields=Object.fromEntries(Object.keys(columns).map(k=>[k,rows[index].findIndex(x=>aliases[k].includes(label(x)))]))
 const result=[],dates=new Set(),shops=new Set(),stages=new Set()
 // Some printed forms use metadata key/value cells above the table instead
 // of repeating scope on every row. Honor only explicit labels and values.
 for(const r of rows.slice(0,index)){
  if(!Array.isArray(r))continue
  for(let i=0;i<r.length;i++)for(const [field,set,convert] of [['date',dates,v=>solar(digits(v))],['shop',shops,shopOf],['stage',stages,stageOf]]){
   const cell=String(r[i]??'').trim(),split=cell.split(/[:：]/u)
   const value=split.length===2&&aliases[field].includes(label(split[0]))?split[1]:aliases[field].includes(label(cell))?r[i+1]:null
   if(value!=null&&String(value).trim()){
    const parsed=convert(value);if(!parsed)return null;set.add(parsed)
   }
  }
 }
 for(const r of rows.slice(index+1)){
  if(!Array.isArray(r)||!r.some(x=>String(x??'').trim()))continue
  const get=k=>fields[k]===-1?'':String(r[fields[k]]??'').trim()
  const name=get('name'),code=get('code'),quantity=reportQty(get('quantity')),unit=unitOf(get('unit'))
  if(!name&&!code||!quantity||!unit||code&&!/^\d{7}$/.test(digits(code)))return null
  if(get('date')){const v=solar(digits(get('date')));if(!v)return null;dates.add(v)}
  if(get('shop')){const v=shopOf(get('shop'));if(!v)return null;shops.add(v)}
  if(get('stage')){const v=stageOf(get('stage'));if(!v)return null;stages.add(v)}
  result.push({name,code:digits(code),quantity,unit})
 }
 if(!result.length||result.length>40||[dates,shops,stages].some(s=>s.size>1))return null
 return {rows:result,date:[...dates][0]??'',shop:[...shops][0]??'',stage:[...stages][0]??''}
}
// PDF text extraction may split a product name across several chunks.
// Only use column anchors explicitly labelled as name/code, quantity and
// unit. Preserve metadata above the heading; never infer arbitrary numbers.
export function reportPdfPositionedRows(lines){
 if(!Array.isArray(lines)||lines.length>300)return null
 const plain=lines.map(r=>Array.isArray(r?.items)?r.items.map(i=>i.s):[])
 if(reportSheetRows(plain))return plain
 for(let hi=0;hi<Math.min(lines.length,20);hi++){
  const items=lines[hi]?.items??[]
  const found=Object.entries(aliases).flatMap(([k,arr])=>{const cell=items.find(i=>arr.includes(label(i.s)));return cell?[{key:k,...cell}]:[]})
  const keys=new Set(found.map(x=>x.key))
  if(!keys.has('quantity')||!keys.has('unit')||!keys.has('name')&&!keys.has('code')||new Set(found.map(x=>x.x)).size!==found.length)continue
  const arranged=found.sort((a,b)=>b.x-a.x)
  const data=lines.slice(hi+1).map(l=>{
   const cells=arranged.map(()=>[])
   for(const t of l.items??[]){
    const ds=arranged.map(a=>Math.abs(a.x-t.x));const j=ds.indexOf(Math.min(...ds));cells[j].push(t)
   }
   return cells.map(c=>c.sort((a,b)=>b.x-a.x).map(i=>i.s).join(' ').trim())
  })
  const sheet=[...plain.slice(0,hi),arranged.map(a=>a.s),...data]
  if(reportSheetRows(sheet))return sheet
 }
 return null
}
function resolve(row,catalog){
 const same=catalog.filter(c=>row.name&&normalizeProductName(c.name)===normalizeProductName(row.name))
 const direct=row.code&&catalog.find(c=>c.code===row.code)
 const alternatives=()=>rankProducts(catalog,row.name||row.code).slice(0,5).map(c=>({code:c.code,name:c.name,unit:c.unit}))
 if(row.code){if(!direct||row.name&&normalizeProductName(direct.name)!==normalizeProductName(row.name))return {code:null,mode:'code-conflict',suggestions:alternatives()};return {code:direct.code,mode:'code',suggestions:[]}}
 if(same.length===1)return {code:same[0].code,mode:'exact-name',suggestions:[]}
 return {code:null,mode:same.length?'ambiguous-name':'suggested-name',suggestions:alternatives()}
}
const qtyEquals=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6
export const sourceStage=r=>{
 const c=String(r.center)
 if(['1002','1007','1010'].includes(c))return 'cut'
 if(r.final===1)return 'pack'
 if(['1005','1011'].includes(c))return 'work'
 return null
}
export function websiteStage(row,report){
 if(['cut','pack','work'].includes(row.stage))return row.stage
 if(['cut','pack','work'].includes(report.stage))return report.stage
 const s=String(row.station??'')
 if(['11','21','31'].includes(s))return 'cut'
 if(['12','22','32'].includes(s))return 'work'
 if(['13','33','41','13-W2'].includes(s)&&report.kind==='packing')return 'pack'
 return null
}
function evidence(row,code,candidates,stage,{orders=false}={}){
 const context=candidates.filter(r=>r.code===code&&r.stage===stage)
 const relevant=context.filter(r=>r.unit===row.unit)
 const exact=relevant.filter(r=>qtyEquals(r.quantity,row.quantity))
 if(!context.length)return {status:'not-found',records:[]}
 if(exact.length===1&&relevant.length===1&&context.length===relevant.length)return {status:orders?'order-only':'exact',records:exact}
 if(exact.length||relevant.length>1)return {status:'ambiguous',records:context.slice(0,20)}
 return {status:'different',records:context.slice(0,20)}
}
export function compareProductionReport(report,catalog,sources){
 const counts=new Map()
 const resolved=report.rows.map(r=>resolve(r,catalog))
 resolved.forEach((v,i)=>{if(v.code){const k=v.code+'|'+report.rows[i].unit;counts.set(k,(counts.get(k)||0)+1)}})
 return report.rows.map((row,i)=>{
  const match=resolved[i],blank={status:'unresolved',records:[]}
  if(!match.code)return {row,match,receipt:blank,actualOrder:blank,order:blank,website:blank}
  if(counts.get(match.code+'|'+row.unit)>1)return {row,match:{...match,mode:'duplicate-input'},receipt:blank,actualOrder:blank,order:blank,website:blank}
  return {row,match,receipt:evidence(row,match.code,sources.receipts,report.stage),actualOrder:evidence(row,match.code,sources.actualOrders??[],report.stage),order:evidence(row,match.code,sources.orders,report.stage,{orders:true}),website:evidence(row,match.code,sources.website,report.stage)}
 })
}
