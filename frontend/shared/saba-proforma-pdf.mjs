// Only positioned PDF text is used. Never interpret arbitrary invoice prices as quantities.
import {proformaIdentityFromRows} from './saba-proforma-target.mjs'
const clean=s=>String(s??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200e\u200f\u202a-\u202e\u200c]/g,'').trim()
const matches=(s,arr)=>arr.some(x=>clean(s).replace(/\s/g,'').toLowerCase()===x)
export function positionedProformaSheet(pages){
 const sheet=[['کد کالا','شرح کالا','تعداد','واحد']]
 for(const items of pages){
  const lines=[]
  for(const item of items){if(!item.str?.trim()||!Array.isArray(item.transform))continue;const x=item.transform[4]+(item.width??0)/2,y=item.transform[5];let l=lines.find(r=>Math.abs(r.y-y)<=2.5);if(!l){l={y,items:[]};lines.push(l)}l.items.push({x,s:clean(item.str)})}
  lines.sort((a,b)=>b.y-a.y)
  const headers=[['کدکالا','کدکالا/خدمت','کد','code','productcode'],['شرحکالا','شرحکالا/خدمت','نامکالا','ناممحصول','description','name'],['تعداد','مقدار','تعداد/مقدار','quantity','qty'],['واحد','واحداندازهگیری','unit']]
  let header=null,hi=-1
  for(let i=0;i<lines.length;i++){
   const candidates=lines.slice(i,i+2).flatMap(l=>l.items),found=headers.map(h=>candidates.find(t=>matches(t.s,h)))
   if(found.every(Boolean)&&new Set(found.map(t=>t.x)).size===4){header=found;hi=i;break}
  }
  if(!header)throw Error('ستون‌های جدول PDF خوانده نشد. نسخه متنی خوانا یا اکسل را انتخاب کنید.')
  const axes=header.map(x=>x.x)
  for(const line of lines.slice(hi+1)){
   // Assign only the four explicit header columns, bounded by the gap between
   // nearby header anchors. Ignore prices/totals and unrecognized records.
   const cells=axes.map(()=>[])
   for(const t of line.items){
    const distances=axes.map(x=>Math.abs(x-t.x)),j=distances.indexOf(Math.min(...distances)),width=Math.min(...axes.filter((_,k)=>k!==j).map(x=>Math.abs(x-axes[j])))/2
    if(distances[j]<=width)cells[j].push(t)
   }
   const row=cells.map(c=>c.sort((a,b)=>b.x-a.x).map(t=>t.s).join(' ').trim())
   const code=row[0].replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
   if(/^\d{7}$/.test(code)){sheet.push([code,row[1],row[2],row[3]]);continue}
   if(row[0]&&/\d/.test(row[0])&&row[1]&&row[2]&&row[3]&&!/جمع|مالیات|مبلغ/.test(row[1]))throw Error('کد یکی از ردیف‌های PDF خوانا نیست؛ برای جلوگیری از ثبت ناقص، از فایل Excel استفاده کنید.')
  }
 }
 if(sheet.length<2)throw Error('ردیف قابل خواندن پیدا نشد. فایل اسکن‌شده یا متن خراب نیازمند نسخه خوانا یا اکسل است.')
 return sheet
}
export async function readProformaPdf(file){
 if(file.size>5000000)throw Error('حجم PDF حداکثر ۵ مگابایت است.')
 const pdfjs=await import('pdfjs-dist')
 const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
 pdfjs.GlobalWorkerOptions.workerSrc=worker.default
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,enableXfa:false})
 try{const doc=await task.promise;if(doc.numPages>30)throw Error('حداکثر ۳۰ صفحه در هر سند.')
 const pages=[];for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i);const t=await p.getTextContent();pages.push(t.items);p.cleanup()}
 const metadata=[];for(const item of pages[0]??[]){if(!item.str?.trim()||!Array.isArray(item.transform))continue;const y=item.transform[5];let l=metadata.find(r=>Math.abs(r.y-y)<=2.5);if(!l){l={y,items:[]};metadata.push(l)}l.items.push({x:item.transform[4],s:clean(item.str)})}
 const identity=proformaIdentityFromRows(metadata.sort((a,b)=>b.y-a.y).map(l=>l.items.sort((a,b)=>b.x-a.x).map(i=>i.s)))
 return {rows:positionedProformaSheet(pages),identity}
 }finally{await task.destroy()}
}
