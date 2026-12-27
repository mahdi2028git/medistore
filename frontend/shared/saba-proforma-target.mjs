import {digits,solar} from './saba-survey.mjs'
const norm=v=>digits(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
export function documentIdentity(number,date){
 const no=digits(number??'').trim(),d=solar(digits(date??'').trim())
 if(!/^\d{1,15}$/.test(no)||!d)throw Error('شماره و تاریخ شمسی پیش‌فاکتور لازم است.')
 return {number:no.replace(/^0+(?=\d)/,''),date:d}
}
// This exact paper was already applied to both workshops. Do not rely on
// current quantities to infer whether it was imported.
export const priorProforma=(doc)=>doc.number==='61'&&doc.date==='1405/10/01'
const units=v=>({'عدد':'عدد','ست':'ست','set':'ست','pcs':'عدد','piece':'عدد'})[norm(v)]
const number=v=>{const s=digits(v??'').trim().replace(/[,٬]/g,'');return /^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)>0&&Number(s)<=1000000?Number(s):null}
const columns=[['کد کالا','کد','code','product code','کد کالا / خدمت'],['نام کالا','نام محصول','شرح کالا','شرح کالا / خدمت','نام','description','name'],['تعداد','تعداد هدف','تعداد / مقدار','تعداد/مقدار','مقدار','quantity','qty'],['واحد','واحد اندازه گیری','واحد اندازه‌گیری','unit']]
export function proformaPreview(sheet,catalog,shops=['1','2']){
 if(!Array.isArray(sheet)||sheet.length>2001)return {rows:[],errors:['حداکثر ۲۰۰۰ ردیف قابل بررسی است.']}
 let header=-1,indices=[]
 for(let i=0;i<Math.min(40,sheet.length);i++){const h=sheet[i]?.map(norm)??[],ix=columns.map(names=>h.findIndex(x=>names.includes(x)));if(ix.slice(0,3).every(x=>x>=0)&&new Set(ix.slice(0,3)).size===3){header=i;indices=ix;break}}
 if(header<0)return {rows:[],errors:['ستون کد کالا، شرح و تعداد شناسایی نشد؛ فایل خوانا یا اکسل سه‌ستونه انتخاب کنید.']}
 const map=new Map(catalog.filter(g=>g.eligible).map(g=>[String(g.code),g])),rows=new Map(),errors=[]
 for(let i=header+1;i<sheet.length;i++){
  const row=sheet[i]??[],[rawCode,rawName,rawQty,rawUnit]=indices.map(j=>row[j]),code=digits(rawCode??'').trim(),name=norm(rawName)
  if(!code&&!name&&!String(rawQty??'').trim())continue
  if(!code&&/^(جمع|مبلغ کل|جمع کل|مالیات|total)/.test(name))continue
  if(columns[0].includes(norm(rawCode))&&columns[1].includes(name))continue
  const g=map.get(code),n=number(rawQty),u=indices[3]>=0?units(rawUnit):g?.basis
  if(!g||!/^\d{7}$/.test(code)||!shops.includes(g.shop)){errors.push('ردیف '+(i+1)+': کد تأییدشده برای کارگاه انتخابی نیست ('+code.slice(0,20)+').');continue}
  if(!name||name!==norm(g.name)){errors.push('ردیف '+(i+1)+': شرح با کد '+code+' مطابقت ندارد.');continue}
  if(n===null||u!==g.basis){errors.push('ردیف '+(i+1)+': تعداد یا واحد '+code+' معتبر نیست.');continue}
  const total=(rows.get(code)?.quantity??0)+n
  if(total>1000000){errors.push('ردیف '+(i+1)+': مقدار تجمیعی بیش از سقف است.');continue}
  rows.set(code,{code,name:g.name,unit:u,quantity:total,shop:g.shop})
 }
 if(!rows.size&&!errors.length)errors.push('ردیف کالایی خوانده نشد.')
 return {rows:[...rows.values()].sort((a,b)=>a.code.localeCompare(b.code)),errors}
}
export function mergeProformaTargets(existing,addition){
 const map=new Map(existing.map(r=>[r.code,r]));for(const r of addition){const prior=map.get(r.code);if(prior&&prior.unit!==r.unit)throw Error('واحد هدف قبلی متفاوت است.');const n=(prior?.quantity??0)+r.quantity;if(n>1000000||r.quantity<=0)throw Error('مجموع هدف باید حداکثر یک میلیون باشد.');map.set(r.code,{...r,quantity:n})}
 return [...map.values()].sort((a,b)=>a.code.localeCompare(b.code))
}
export function proformaCanonical(rows){return JSON.stringify(rows.map(r=>[r.code,r.unit,r.quantity]).sort((a,b)=>a[0].localeCompare(b[0])))}

// Metadata is proposed only when explicit heading/value pairs yield one unambiguous date and serial.
export function proformaIdentityFromRows(rows){
 const nums=new Set(),dates=new Set(),serial=/^(شماره (سریال|پیش فاکتور|پیش‌فاکتور|سند)|invoice no|invoice number|serial number)$/i,dateLabel=/^(تاریخ|تاریخ سند|تاریخ پیش فاکتور|invoice date|date)$/i
 for(const row of (rows??[]).slice(0,40)){const cells=(row??[]).map(v=>norm(v)).filter(Boolean);for(let i=0;i<cells.length;i++){
  const value=cells[i],parts=value.split(/\s*[:：]\s*/),label=parts[0],adj=[parts[1],cells[i+1],cells[i-1]].filter(Boolean)
  if(serial.test(label))for(const x of adj)if(/^\d{1,15}$/.test(x))nums.add(x.replace(/^0+(?=\d)/,''))
  if(dateLabel.test(label))for(const x of adj){const d=solar(x);if(d)dates.add(d)}
 }}
 return nums.size===1&&dates.size===1?{number:[...nums][0],date:[...dates][0]}:null
}
