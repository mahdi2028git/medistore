import {digits} from './saba-survey.mjs'
import {targetEditText} from './saba-target-draft.mjs'
const norm=v=>digits(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
export function previewTargetImport(sheet,catalog){
 if(!Array.isArray(sheet)||sheet.length<2||sheet.length>2001)return {rows:[],errors:['فایل باید حداکثر ۲۰۰۰ ردیف کالا داشته باشد.']}
 const header=sheet[0].map(norm),columns=[['کد','کد کالا','code'],['نام','نام کالا','نام محصول','product name','name'],['هدف','هدف تولید','تعداد هدف','مقدار هدف','target qty','quantity']].map(names=>header.findIndex(x=>names.includes(x)))
 if(columns.some(i=>i<0)||new Set(columns).size!==3)return {rows:[],errors:['ستون‌های کد کالا، نام محصول و تعداد هدف لازم است.']}
 const eligible=new Map(catalog.filter(g=>g.eligible).map(g=>[String(g.code),g])),seen=new Set(),rows=[],errors=[]
 for(const [i,row] of sheet.slice(1).entries()){
  if(!Array.isArray(row)||row.every(v=>v===null||v===undefined||String(v).trim()===''))continue
  const [code,name,target]=columns.map(j=>row[j]),id=digits(code??'').trim(),n=targetEditText(target),g=eligible.get(id)
  if(!/^\d{7}$/.test(id)||!g){errors.push('ردیف '+(i+2)+': کد معتبر این کارگاه نیست.');continue}
  if(seen.has(id)){errors.push('ردیف '+(i+2)+': کد تکراری است.');continue}seen.add(id)
  if(!norm(name)||norm(name)!==norm(g.name)){errors.push('ردیف '+(i+2)+': نام با کد کالا مطابقت ندارد.');continue}
  if(!/^\d+$/.test(n)||!Number.isSafeInteger(Number(n))||Number(n)>1000000){errors.push('ردیف '+(i+2)+': تعداد صحیح صفر تا یک میلیون لازم است.');continue}
  rows.push({code:id,name:g.name,unit:g.basis,quantity:Number(n)})
 }
 return {rows,errors}
}
