
import {normalizeProductName} from './product-name-search.mjs'
import {reportCatalog,expectedQuantity,parseOperatorReport} from './saba-operator-report.mjs'
import {validPaperPage} from './saba-paper-reports.mjs'
import {csvOrSheetPaste} from './saba-commercial-manager-inputs.mjs'
import {solar,digits} from './saba-survey.mjs'
import {rollVariance,sumRollVariances} from './saba-roll-variance.mjs'

const f=n=>Math.round(n*1e6)/1e6
const eq=(a,b)=>Math.abs(a-b)<1e-6
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e7
const uniq=a=>[...new Set(a)]
const name=v=>normalizeProductName(String(v??''))
function exactGood(catalog,rawCode,rawName){
 const code=digits(String(rawCode??'')).trim(),text=name(rawName)
 if(code){const g=catalog.find(g=>g.code===code);return g&&(!text||name(g.name)===text)?g:null}
 const matches=catalog.filter(g=>text&&name(g.name)===text)
 return matches.length===1?matches[0]:null
}
const allowedMeta=['power','station','rollCount','rollLengthMeters','lots','ocrConfidence','ocrTruncated']
export function validPaperMeta(meta){
 if(meta==null)return true
 if(typeof meta!=='object'||Array.isArray(meta)||Object.keys(meta).some(k=>!allowedMeta.includes(k)))return false
 if(meta.ocrConfidence!==undefined&&(!Number.isFinite(meta.ocrConfidence)||meta.ocrConfidence<0||meta.ocrConfidence>1))return false
 if(meta.ocrTruncated!==undefined&&typeof meta.ocrTruncated!=='boolean')return false
 if(meta.power!==undefined&&(!Number.isSafeInteger(meta.power)||meta.power<0||meta.power>1440))return false
 if(meta.station!==undefined&&!['11','12','13','13-W2','21','22','31','32','33','41'].includes(meta.station))return false
 if(meta.rollCount!==undefined&&(!Number.isSafeInteger(meta.rollCount)||meta.rollCount<1||meta.rollCount>1e6))return false
 if(meta.rollLengthMeters!==undefined&&(!num(meta.rollLengthMeters)||meta.rollLengthMeters<=0))return false
 if(meta.lots!==undefined&&(!Array.isArray(meta.lots)||meta.lots.length>40||meta.lots.some(x=>!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['row','laidLengthMeters','laidCount','supplierShortfallMeters','rollCount','rollLengthMeters','closedWithoutRemainder','reusableRemainderMeters'].includes(k))||!Number.isInteger(x.row)||x.row<0||x.row>=40||Object.entries(x).some(([k,v])=>k==='closedWithoutRemainder'?typeof v!=='boolean':k!=='row'&&!num(v))||x.closedWithoutRemainder===true&&num(x.reusableRemainderMeters)&&x.reusableRemainderMeters>0)))return false
 return true
}
// Review source quantities, not a reconstruction from nominal roll length.
// Discrepancies/supplier shortfalls are evidence; never add them to waste.
export function analyzePaperIntake(page,snapshot,meta={},today){
 if(!validPaperPage(page,today)||!validPaperMeta(meta)||!snapshot)return null
 const catalog=snapshot.catalog,choices=page.shop?reportCatalog(snapshot,[page.shop]).products:[]
 const reasons=[...page.uncertainty],mapped=[],calcs=[],native=[]
 const need=(v)=>reasons.push(v)
 if(!page.date||!page.shop||!page.stage)need('تاریخ، کارگاه یا مرحله نامشخص است.')
 if(!page.rows.length)need('ردیف قابل‌خواندن پیدا نشد.')
 const lotMap=new Map((meta?.lots??[]).map(l=>[l.row,l]))
 if(lotMap.size!==(meta?.lots??[]).length||[...lotMap].some(([i])=>i>=page.rows.length))need('اطلاعات سری برش تکراری یا نامعتبر است.')
 const totals=new Map()
 for(const [index,r] of page.rows.entries()){
  const g=exactGood(catalog,r.code??r.codeRaw,r.nameRaw)
  if(!g){need('کالا یا تعداد ردیف '+(index+1)+' را بررسی کنید.');mapped.push({...r,code:null});continue}
  const stageChoices=choices.find(p=>p.code===g.code)?.choices.filter(c=>c.mode===page.stage&&(!meta?.station||c.station===meta.station))??[]
  const suggestedUnit=!r.unit&&new Set(stageChoices.map(c=>c.unit)).size===1?stageChoices[0]?.unit??null:null
  if(!num(r.quantity)||!Number.isSafeInteger(r.quantity)||r.quantity<=0){need('تعداد ردیف '+(index+1)+' را بررسی کنید.');mapped.push({...r,code:g.code});calcs.push({row:index+1,code:g.code,quantity:r.quantity,unit:r.unit,suggestedUnit,materials:[]});continue}
  const possible=stageChoices.filter(c=>c.unit===r.unit)
  const mats=r.materials.map(m=>{const x=exactGood(catalog,m.code??m.codeRaw,m.nameRaw);return {...m,code:x?.code??null}})
  const complete=mats.length>0&&mats.every(m=>m.code&&num(m.net)&&num(m.waste)&&catalog.find(c=>c.code===m.code)?.unit===m.unit)&&new Set(mats.map(m=>m.code)).size===mats.length
  const lines=possible.flatMap(c=>c.variants.map(v=>({choice:c,variant:v})))
  const matching=complete?lines.filter(({variant:v})=>v.materials.length===mats.length&&v.materials.every(m=>mats.some(a=>a.code===m.code&&a.unit===m.unit))):[]
  const single=matching.length===1?matching[0]:null
  if(!possible.length)need('مرحله یا واحد ردیف '+(index+1)+' با کالا سازگار نیست.')
  if(!single)need('مصرف واقعی یا فرمول دقیق ردیف '+(index+1)+' کامل و یکتا نیست.')
  mapped.push({...r,code:g.code,materials:mats})
  const lot=lotMap.get(index),calc={row:index+1,code:g.code,quantity:r.quantity,unit:r.unit,suggestedUnit,materials:[]}
  if(lot&&page.stage==='cut'){
   calc.lot={...lot}
   const metre=mats.filter(m=>m.unit==='متر')
   if(metre.length===1){
    const variance=rollVariance(lot,metre[0].net,metre[0].waste);calc.rollVariance=variance
    if(variance.laidMeters!==null){calc.laidMeters=variance.laidMeters;if(num(metre[0].net)&&!eq(variance.laidMeters,metre[0].net))need('اختلاف طول قد و مصرف نوشته‌شده در ردیف '+(index+1)+'.')}
    if(variance.overageMeters!==null)need('متراژ مصرف و باقی‌مانده از متراژ اسمی طاقه در ردیف '+(index+1)+' بیشتر است.')
   }
  }
  if(single){
   const {choice:c,variant:v}=single;calc.formula={key:v.key,outputQuantity:v.outputQuantity}
   for(const a of mats){const m=v.materials.find(m=>m.code===a.code),expected=expectedQuantity(r.quantity,v.outputQuantity,m.quantity)
    if(expected===null){need('مقدار فرمول قابل محاسبه نیست.');continue}
    const gross=f(a.net+a.waste);const mcalc={code:a.code,unit:a.unit,net:a.net,waste:a.waste,gross,expected,difference:f(a.net-expected)}
    if(a.unit==='متر'&&v.materials.filter(m=>m.unit==='متر').length===1){const coefficient=Number(m.quantity)/Number(v.outputQuantity);mcalc.coefficient=coefficient;mcalc.orderEquivalent=f(gross/coefficient);mcalc.wasteEquivalent=f(a.waste/coefficient)
     const key=g.code+'|'+m.code+'|'+v.key;const total=totals.get(key)??{code:g.code,materialCode:m.code,quantity:0,net:0,waste:0,coefficient};total.quantity+=r.quantity;total.net=f(total.net+a.net);total.waste=f(total.waste+a.waste);totals.set(key,total)
     if(!eq(a.net,expected))need('مصرف نوشته‌شده با مقدار فرمول در ردیف '+(index+1)+' اختلاف دارد.')
    }
    calc.materials.push(mcalc)
   }
   native.push({station:c.station,stage:c.stage,productCode:g.code,quantity:r.quantity,formulaKey:v.key,materials:mats.map(m=>({code:m.code,net:m.net,waste:m.waste})),cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:null,cutUnknownWasteMeters:null,...(page.stage==='cut'&&page.shop==='1'?{rollCount:meta?.rollCount??null,rollLengthMeters:meta?.rollLengthMeters??null}:{})})
  }
  calcs.push(calc)
 }
 const totalCalcs=[...totals.values()].map(x=>({...x,gross:f(x.net+x.waste),orderEquivalent:f((x.net+x.waste)/x.coefficient),wasteEquivalent:f(x.waste/x.coefficient)}))
 if(new Set(native.map(r=>r.station+'|'+r.stage+'|'+r.productCode)).size!==native.length)need('چند سری از یک کالا وجود دارد؛ جمع و جزئیات باید بازبینی شوند.')
 if(!Number.isSafeInteger(meta?.power))need('مدت قطعی برق در فرم مشخص نیست.')
 return {page:{...page,rows:mapped},reasons:uniq(reasons).slice(0,50),calculations:{rows:calcs,totals:totalCalcs,rollVariance:page.stage==='cut'&&calcs.length===page.rows.length?sumRollVariances(calcs.map(c=>c.rollVariance)):null},nativeRows:native}
}
export function nativePaperCandidate(analysis,meta,snapshot,today,closed,id,{confirmed=false}={}){
 if(!analysis||!analysis.page.shop||!analysis.nativeRows.length||analysis.nativeRows.length!==analysis.page.rows.length)return null
 const history=analysis.page.date!==today
 if(history&&(!confirmed||analysis.page.stage!=='cut'||!analysis.page.date||analysis.page.date>today))return null
 const reviewWarning=r=>/^اختلاف طول قد و مصرف نوشته‌شده|^مصرف نوشته‌شده با مقدار فرمول|^چند سری از یک کالا|^متراژ مصرف و باقی‌مانده/.test(r)
 if(analysis.reasons.some(r=>!confirmed||!reviewWarning(r)))return null
 let rows=analysis.nativeRows
 if(new Set(rows.map(r=>r.station+'|'+r.stage+'|'+r.productCode)).size!==rows.length){
  // Separate cut lots may be combined into one native line only after explicit
  // review. Exact formula/unit and distinct source lot indices are required.
  if(!confirmed||analysis.page.stage!=='cut'||!Array.isArray(meta?.lots)||meta.lots.length!==rows.length||new Set(meta.lots.map(l=>l.row)).size!==rows.length)return null
  const by=new Map()
  for(const [i,r] of rows.entries()){
   const lot=meta.lots.find(l=>l.row===i);if(!lot)return null
   const key=r.station+'|'+r.stage+'|'+r.productCode,old=by.get(key)
   if(old){if(old.formulaKey!==r.formulaKey||old.materials.length!==r.materials.length||r.materials.some(m=>!old.materials.some(x=>x.code===m.code)))return null
    old.quantity+=r.quantity;for(const m of r.materials){const x=old.materials.find(a=>a.code===m.code);x.net=f(x.net+m.net);x.waste=f(x.waste+m.waste)}
    if(Object.hasOwn(old,'rollCount')){if(!Number.isSafeInteger(lot.rollCount)||!num(lot.rollLengthMeters)||old.rollLengthMeters!==lot.rollLengthMeters||old.rollCount===null){old.rollCount=null;old.rollLengthMeters=null}else old.rollCount+=lot.rollCount}
   }else{const x={...r,materials:r.materials.map(m=>({...m}))};if(Object.hasOwn(x,'rollCount')){x.rollCount=Number.isSafeInteger(lot.rollCount)?lot.rollCount:null;x.rollLengthMeters=num(lot.rollLengthMeters)?lot.rollLengthMeters:null}by.set(key,x)}
  }
  rows=[...by.values()]
 }
 const validationDate=analysis.page.date
 return parseOperatorReport({id,date:validationDate,shop:analysis.page.shop,power:meta.power,rows},{today:validationDate,allowed:[analysis.page.shop],snapshot,closed})
}
export const intakeSchema=`CREATE TABLE IF NOT EXISTS saba_paper_auto_intake_v1 (
 source_sha TEXT NOT NULL,page INTEGER NOT NULL,actor TEXT NOT NULL,received INTEGER NOT NULL,
 source_name TEXT NOT NULL,shop TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','native-pending')),
 native_id TEXT,original_payload TEXT NOT NULL,analysis TEXT NOT NULL,PRIMARY KEY(source_sha,page))`
export const intakeLookup='SELECT status,native_id,analysis,original_payload,shop FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=?'

const numberText=v=>{const t=digits(String(v??'')).trim().replace(/٬/g,'').replace(/٫/g,'.');return /^\d+(?:\.\d{1,6})?$/.test(t)?Number(t):null}
const requiredCols=['date','shop','stage','station','power','product_code','product_name','quantity','unit','material_code','material_name','material_unit','net','waste']
// A structured text file may repeat the output row for each component. Require
// explicit column names and never convert arbitrary photographed numbers.
export function structuredPaperText(source,today){
 let doc;try{doc=JSON.parse(source.replace(/^\uFEFF/,''))}catch{}
 if(doc?.pages&&Array.isArray(doc.pages)&&doc.pages.length<=30&&doc.pages.length&&new Set(doc.pages.map(p=>p.page)).size===doc.pages.length){
  const pages=doc.pages.map(raw=>{const {meta,...page}=raw;return {page,meta:meta??{}}})
  return pages.every(x=>validPaperPage(x.page,today)&&validPaperMeta(x.meta))?pages:null
 }
 const sheet=csvOrSheetPaste(source);if(!sheet||sheet.length>300)return null
 const header=sheet[0]?.map(x=>String(x).trim().toLowerCase());if(!header||!requiredCols.every(c=>header.includes(c))||new Set(header).size!==header.length)return null
 const get=(r,k)=>String(r[header.indexOf(k)]??'').trim(),rows=new Map(),scope=new Set(),power=new Set(),stations=new Set()
 let date,shop,stage
 for(const r of sheet.slice(1)){
  if(!r.some(x=>String(x).trim()))continue
  date=solar(digits(get(r,'date')));shop=digits(get(r,'shop'));stage=get(r,'stage');const p=numberText(get(r,'power')),station=get(r,'station')
  if(!date||!['1','2'].includes(shop)||!['cut','work','pack'].includes(stage)||p===null||!station)return null
  scope.add([date,shop,stage].join('|'));power.add(p);stations.add(station)
  const code=digits(get(r,'product_code')),nameRaw=get(r,'product_name'),q=numberText(get(r,'quantity')),unit=get(r,'unit'),material=digits(get(r,'material_code')),mn=get(r,'material_name'),mu=get(r,'material_unit'),net=numberText(get(r,'net')),waste=numberText(get(r,'waste'))
  if(!/^\d{7}$/.test(code)||!/^\d{7}$/.test(material)||q===null||net===null||waste===null)return null
  const key=code+'|'+q+'|'+unit,old=rows.get(key)??{nameRaw:nameRaw||null,codeRaw:code,quantityRaw:get(r,'quantity'),unitRaw:unit,code,quantity:q,unit,materials:[]}
  if(old.nameRaw!==(nameRaw||null)||old.materials.some(m=>m.code===material))return null
  old.materials.push({nameRaw:mn||null,codeRaw:material,netRaw:get(r,'net'),wasteRaw:get(r,'waste'),unitRaw:mu,code:material,net,waste,unit:mu});rows.set(key,old)
 }
 if(scope.size!==1||power.size!==1||stations.size!==1||!rows.size||source.length>18000)return null
 const page={page:1,dateRaw:date,date,shop,stage,rawText:source,rows:[...rows.values()],uncertainty:[]},meta={power:[...power][0],station:[...stations][0]}
 return validPaperPage(page,today)&&validPaperMeta(meta)?[{page,meta}]:null
}

// Preserve clearly labelled columns from extracted sheets. Complex compound
// cells stay in raw text; ambiguous quantities are not silently reduced.
export function visiblePaperTable(sheet,today,sourceText=''){
 if(!Array.isArray(sheet)||sheet.length>300)return null
 const norm=x=>name(x).replace(/\s+/gu,'')
 const aliases={name:['نام کالا','نام محصول','نام محصول نیمه ساخته','نام محصول نیمه‌ساخته','شرح کالا'],code:['کد کالا','کد محصول'],quantity:['تعداد','مقدار','تعداد تولید','مقدار تولید'],unit:['واحد','واحد کالا'],material:['نوع محصول مصرفی','نام ماده مصرفی','نام محصول مصرفی','مواد مصرفی'],net:['مقدار محصول مصرفی','مقدار مصرف','مصرف'],waste:['ضایعات','مقدار ضایعات'],materialUnit:['واحد مصرف','واحد ماده']}
 const idx=sheet.findIndex((r,i)=>i<20&&Array.isArray(r)&&r.some(x=>aliases.name.map(norm).includes(norm(x)))&&r.some(x=>aliases.quantity.map(norm).includes(norm(x))))
 if(idx<0)return null
 const fields=Object.fromEntries(Object.entries(aliases).map(([k,a])=>[k,sheet[idx].findIndex(x=>a.map(norm).includes(norm(x)))]))
 const dates=new Set(),shops=new Set(),stages=new Set()
 const metadata=[...sheet.slice(0,idx).flat(),...String(sourceText).split('\n')]
 for(const x of metadata){const t=digits(String(x??''));for(const d of t.matchAll(/(?:14|13)\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}/g)){const v=solar(d[0]);if(v&&v<=today)dates.add(v)}for(const sh of t.matchAll(/کارگاه\s*[:：]?\s*([12])/g))shops.add(sh[1]);if(/(?:فرم|گزارش)\s*(?:تولید\s*)?برش(?:\s*کاری)?/.test(t))stages.add('cut');if(/(?:فرم|گزارش)\s*(?:تولید\s*)?بسته.?بندی/.test(t))stages.add('pack')}
 const date=dates.size===1?[...dates][0]:null,shop=shops.size===1?[...shops][0]:null,stage=stages.size===1?[...stages][0]:null
 const get=(r,k)=>fields[k]<0?'':String(r[fields[k]]??'').trim()
 const parseQuantity=v=>{const t=digits(v).replace(/\s/g,''),m=t.match(/^(\d+)\+(\d+)=(\d+)$/);if(m)return Number(m[1])+Number(m[2])===Number(m[3])?Number(m[3]):null;return numberText(t)}
 const measure=v=>{const t=digits(v).replace(/٬/g,'').trim(),m=t.match(/^(\d+(?:[.٫/]\d{1,6})?)\s*(متر|عدد|سانتی\s*متر|کیلوگرم|گرم|جفت|ست)?$/);return m?{value:numberText(m[1].replace('/','.')),unit:m[2]?.replace(/\s+/g,' ')??null}:{value:null,unit:null}}
 const rows=[]
 for(const r of sheet.slice(idx+1)){
  const n=get(r,'name'),c=digits(get(r,'code')),q=get(r,'quantity'),u=get(r,'unit'),mat=get(r,'material'),net=get(r,'net'),waste=get(r,'waste'),mu=get(r,'materialUnit')
  if(!n&&!c&&!q)continue
  const a=measure(net),b=measure(waste),materialUnit=mu||a.unit||b.unit
  rows.push({nameRaw:n||null,codeRaw:c||null,quantityRaw:q||null,unitRaw:u||null,code:/^\d{7}$/.test(c)?c:null,quantity:parseQuantity(q),unit:u||null,materials:mat||net||waste?[{nameRaw:mat||null,codeRaw:null,netRaw:net||null,wasteRaw:waste||null,unitRaw:materialUnit||null,code:null,net:a.value,waste:b.value,unit:materialUnit||null}]:[]})
 }
 if(!rows.length||rows.length>40)return null
 return {date,shop,stage,rows}
}

export const nativeConflict=` AND NOT EXISTS (SELECT 1 FROM saba_daily_inbox i,json_each(CASE WHEN json_valid(i.payload) THEN i.payload ELSE '{}' END,'$.rows') r WHERE json_valid(i.payload) AND i.status NOT IN ('rejected','voided') AND CAST(json_extract(i.payload,'$.shop') AS TEXT)=? AND json_extract(i.payload,'$.date')=? AND COALESCE(json_extract(r.value,'$.productCode'),json_extract(r.value,'$.code')) IN (SELECT value FROM json_each(?)))`

export const reviewAttemptSchema=`CREATE TABLE IF NOT EXISTS saba_paper_auto_review_attempt_v1(
 attempt_id TEXT PRIMARY KEY,source_sha TEXT NOT NULL,page INTEGER NOT NULL,actor TEXT NOT NULL,
 received INTEGER NOT NULL,previous_analysis TEXT NOT NULL,reviewed_analysis TEXT NOT NULL)`

