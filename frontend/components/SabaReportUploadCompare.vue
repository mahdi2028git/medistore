<script setup>
import {computed,ref,onBeforeUnmount} from 'vue'
import {solar} from '../shared/saba-survey.mjs'
import {reportSheetRows,reportPdfPositionedRows,parseReportComparison} from '../shared/saba-report-upload.mjs'
import {csvOrSheetPaste} from '../shared/saba-commercial-manager-inputs.mjs'
const props=defineProps({allowed:{type:Array,required:true},owner:Boolean,today:{type:String,required:true}})
const emit=defineEmits(['saved'])
const empty=()=>({name:'',code:'',quantity:'',unit:'عدد'})
const file=ref(null),fileHash=ref(''),imageUrl=ref(''),rawText=ref(''),originalPage=ref(null),sourcePages=ref([]),pageIndex=ref(0),date=ref(''),shop=ref(props.allowed.length===1?props.allowed[0]:''),stage=ref(''),rows=ref([empty()]),result=ref(null),busy=ref(false),error=ref(''),notice=ref(''),confirmed=ref(false)
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d])
const stages={cut:'برش',work:'دوخت / نیمه‌ساخته',pack:'بسته‌بندی'}
const units=['عدد','ست','قطعه','جفت','برش','متر','سانتی متر','گرم','کیلوگرم']
const labels={exact:'ردیف هم‌مقدار و هم‌مشخصات', 'order-only':'فقط سفارش تولید هم‌مقدار',ambiguous:'چند ردیف؛ نیازمند تطبیق',different:'اختلاف مرحله، مقدار یا واحد','not-found':'در داده واردشده پیدا نشد',unresolved:'کد کالا نیازمند بررسی'}
const websiteStatuses={approved:'تأییدشده',registered:'ثبت‌شده',pending:'در انتظار بررسی',checked:'بررسی‌شده (مستند کاغذی)',unknown:'نامشخص'}
function invalidate(){result.value=null;confirmed.value=false;notice.value=''}
const body=computed(()=>parseReportComparison({date:solar(date.value),shop:shop.value,stage:stage.value,rows:rows.value},props.today))
const pageNumber=computed(()=>originalPage.value?.page??pageIndex.value+1)
function resetPreview(){if(imageUrl.value)URL.revokeObjectURL(imageUrl.value);imageUrl.value='';sourcePages.value=[];pageIndex.value=0;originalPage.value=null;rawText.value='';rows.value=[empty()];date.value='';stage.value='';shop.value=props.allowed.length===1?props.allowed[0]:'';invalidate()}
onBeforeUnmount(()=>{if(imageUrl.value)URL.revokeObjectURL(imageUrl.value)})
function applyParsed(parsed){if(!parsed)return false;rows.value=parsed.rows;date.value=parsed.date||'';shop.value=props.allowed.includes(parsed.shop)?parsed.shop:props.allowed.length===1?props.allowed[0]:'';stage.value=parsed.stage||'';return true}
function loadPage(i){pageIndex.value=Number(i);invalidate();originalPage.value=null;rows.value=[empty()];date.value='';stage.value='';shop.value=props.allowed.length===1?props.allowed[0]:''
 const p=sourcePages.value[pageIndex.value];if(!p)return
 if(p.json){const j=p.json;originalPage.value=j;rawText.value=String(j.rawText||'').slice(0,18000);date.value=solar(j.date)||'';shop.value=props.allowed.includes(j.shop)?j.shop:'';stage.value=Object.hasOwn(stages,j.stage)?j.stage:'';rows.value=j.rows.slice(0,40).map(r=>({name:r.nameRaw??'',code:r.code??r.codeRaw??'',quantity:r.quantity??r.quantityRaw??'',unit:r.unit??r.unitRaw??'عدد'}))}
 else{rawText.value=p.text.slice(0,18000);applyParsed(reportSheetRows(p.rows??[]))}
}
// Group positioned text into table columns. A PDF lacking explicit quantity/unit
// headers is never interpreted numerically; retained text is a human reference.
async function pdfPages(bytes){
 const pdfjs=await import('pdfjs-dist'),worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
 pdfjs.GlobalWorkerOptions.workerSrc=worker.default
 const task=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,enableXfa:false})
 try{const doc=await task.promise;if(doc.numPages>30)throw Error('حداکثر ۳۰ صفحه در هر سند.')
 const out=[];for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i),t=await p.getTextContent(),lines=[]
  for(const item of t.items){if(!item.str?.trim()||!Array.isArray(item.transform))continue;const y=item.transform[5],x=item.transform[4]+(item.width??0)/2;let l=lines.find(r=>Math.abs(r.y-y)<=2.5);if(!l){l={y,items:[]};lines.push(l)}l.items.push({x,s:item.str.trim()})}
  lines.sort((a,b)=>b.y-a.y);const sheet=lines.map(r=>r.items.sort((a,b)=>b.x-a.x).map(i=>i.s));out.push({rows:reportPdfPositionedRows(lines)??sheet,text:sheet.map(r=>r.join('\t')).join('\n')});p.cleanup()
 }return out}finally{await task.destroy()}
}
async function selectFile(e){if(busy.value)return;resetPreview();error.value='';file.value=null;fileHash.value='';const f=e.target.files?.[0];if(!f)return
 if(f.size>5000000){error.value='حداکثر اندازه فایل ۵ مگابایت است.';return}
 busy.value=true
 try{file.value=f;const bytes=await f.arrayBuffer();fileHash.value=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
 if(/\.(png|jpe?g|webp)$/i.test(f.name)){imageUrl.value=URL.createObjectURL(f);notice.value='تصویر را بررسی و داده خوانده‌شده را در جدول وارد کنید. تشخیص خودکار تصویر فعال نیست.'}
 else if(/\.json$/i.test(f.name)){const j=JSON.parse(await f.text());if(!Array.isArray(j.pages)||!j.pages.length||j.pages.length>30||j.pages.some(p=>!Array.isArray(p?.rows)||!p.rows.length||p.rows.length>40))throw Error('ساختار JSON گزارش معتبر نیست.');sourcePages.value=j.pages.map(p=>({json:p}));loadPage(0)}
 else if(/\.xlsx$/i.test(f.name)){const {default:read}=await import('read-excel-file/browser');const data=await read(f);const sheets=Array.isArray(data[0])?[{data}]:data;if(!sheets.length||sheets.length>30)throw Error('تعداد برگه‌ها بیش از حد است.');sourcePages.value=sheets.map(s=>({rows:s.data,text:s.data.map(r=>r.join('\t')).join('\n')}));loadPage(0)}
 else if(/\.(csv|tsv|txt)$/i.test(f.name)){const t=await f.text();rawText.value=t.slice(0,18000);applyParsed(reportSheetRows(csvOrSheetPaste(t)))}
 else if(/\.pdf$/i.test(f.name)){sourcePages.value=await pdfPages(bytes);loadPage(0);if(!rawText.value)notice.value='این صفحه اسکن‌شده است؛ متن را دستی وارد کنید.'}
 else throw Error('فرمت فایل پشتیبانی نمی‌شود. فایل قدیمی XLS را به XLSX یا CSV تبدیل کنید.')
 }catch(err){error.value=err?.message||'فایل خوانده نشد؛ متن را بررسی کنید.'}finally{busy.value=false}
}
function choose(i,c){rows.value[i]={...rows.value[i],code:c.code,name:c.name};invalidate()}
async function compare(){if(!body.value||!file.value||busy.value)return;error.value='';busy.value=true;confirmed.value=false;const request=body.value,signature=JSON.stringify(request);try{const answer=await $fetch('/api/planning/saba-report-upload-compare',{method:'POST',body:request,retry:0,cache:'no-store'});if(signature===JSON.stringify(body.value))result.value=answer}catch{error.value='تطبیق ممکن نشد؛ تاریخ و دسترسی را بررسی کنید.'}finally{busy.value=false}}
async function save(){if(!props.owner||!confirmed.value||!body.value||!fileHash.value||!result.value||busy.value)return;busy.value=true;error.value='';try{
 const cur=body.value,raw=rawText.value.trim()||cur.rows.map(r=>[r.name,r.code,r.quantity,r.unit].join(' | ')).join('\n')
 const p={page:pageNumber.value,dateRaw:originalPage.value?.dateRaw??date.value,date:cur.date,shop:cur.shop,stage:cur.stage,rawText:raw.slice(0,18000),rows:cur.rows.map((r,i)=>{
  const prior=originalPage.value?.rows?.[i],match=result.value.rows[i]?.match?.code
  const materials=(prior?.materials??[]).map(m=>({nameRaw:m.nameRaw??null,codeRaw:m.codeRaw??null,netRaw:m.netRaw??null,wasteRaw:m.wasteRaw??null,unitRaw:m.unitRaw??null,code:m.code??null,net:m.net??null,waste:m.waste??null,unit:m.unit??null}))
  return {nameRaw:prior?.nameRaw??r.name??null,codeRaw:prior?.codeRaw??r.code??null,quantityRaw:prior?.quantityRaw??String(rows.value[i].quantity),unitRaw:prior?.unitRaw??r.unit,code:match??null,quantity:r.quantity,unit:r.unit,materials}
 }),uncertainty:['استخراج و تطبیق اولیه؛ ثبت در سپیدار یا تولید قطعی نیست.']}
 const response=await $fetch('/api/planning/saba-paper-reports',{method:'POST',body:{sourceSha256:fileHash.value,sourceName:file.value.name,pages:[p]},retry:0,cache:'no-store'})
 if(response.productionEffect!==false)throw Error();notice.value=response.inserted?'مستند برای بررسی ذخیره شد؛ بدون اثر بر تولید و انبار.':'این صفحه قبلاً ذخیره شده است.';emit('saved')
 }catch(e){error.value=e?.statusCode===409?'این صفحه قبلاً با متن دیگری ثبت شده؛ اصل محفوظ است.':'ذخیره مستند انجام نشد.'}finally{busy.value=false}}
</script>
<template>
 <details class="upload" dir="rtl">
  <summary>آپلود و تطبیق گزارش تولید با سپیدار</summary>
  <p>فایل گزارش را انتخاب کنید. نتیجه از اطلاعات واردشدهٔ سپیدار و گزارش‌های سایت جداگانه محاسبه می‌شود؛ اتصال زنده نیست.</p>
  <label>فایل گزارش <input type="file" accept=".json,.csv,.tsv,.txt,.xlsx,.pdf,.png,.jpg,.jpeg,.webp" :disabled="busy" @change="selectFile"></label>
  <p class="hint">اکسل یا CSV: ستون نام کالا یا کد، تعداد واقعی و واحد لازم است؛ تاریخ، کارگاه، مرحله اختیاری‌اند. PDF متنی قابل خواندن است. عکس/اسکن نیاز به خوانش دستی دارد.</p>
  <p v-if="error" role="alert" class="error">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
  <template v-if="file">
   <label v-if="sourcePages.length>1">صفحه / برگه<select :value="pageIndex" :disabled="busy" @change="loadPage($event.target.value)"><option v-for="(_,i) in sourcePages" :key="i" :value="i">{{fa(i+1)}}</option></select></label>
   <img v-if="imageUrl" :src="imageUrl" alt="اصل گزارش انتخاب‌شده">
   <details v-if="rawText"><summary>متن خوانده‌شده از فایل</summary><pre>{{rawText}}</pre></details>
   <div class="scope" @input="invalidate">
    <label>تاریخ شمسی<input v-model="date" placeholder="۱۴۰۵/۱۰/۰۵" dir="ltr"></label>
    <label>کارگاه<select v-model="shop"><option value="">انتخاب کنید</option><option v-for="w in allowed" :key="w" :value="w">{{fa(w)}}</option></select></label>
    <label>مرحله<select v-model="stage"><option value="">انتخاب کنید</option><option v-for="(n,k) in stages" :key="k" :value="k">{{n}}</option></select></label>
   </div>
   <article v-for="(r,i) in rows" :key="i" class="row" @input="invalidate">
    <label>نام کالا<input v-model="r.name" maxlength="250"></label>
    <label>کد کالا (در صورت وجود)<input v-model="r.code" maxlength="7" inputmode="numeric"></label>
    <label>تعداد واقعی<input v-model="r.quantity" inputmode="decimal"></label>
    <label>واحد<select v-model="r.unit"><option v-for="u in units" :key="u" :value="u">{{u}}</option></select></label>
    <button v-if="rows.length>1&&!originalPage" type="button" :disabled="busy" @click="rows.splice(i,1);invalidate()">حذف ردیف</button>
   </article>
   <button type="button" :disabled="busy||rows.length>=40||!!originalPage" @click="rows.push(empty());invalidate()">افزودن ردیف</button>
   <button type="button" :disabled="busy||!body" @click="compare">{{busy?'در حال بررسی…':'تطبیق با ثبت‌های قبلی'}}</button>
   <template v-if="result">
    <p class="hint">سپیدار: آخرین رسید {{fa(result.receiptCoverage?.lastDate)}}؛ آخرین سفارش {{fa(result.orderCoverage?.lastDate)}}؛ تاریخ مرجع داده سفارش {{fa(result.orderCoverage?.asOf)}}. نبود ردیف فقط به معنای پیدا نشدن در داده واردشده است، نه عدم ثبت قطعی در سپیدار.</p>
    <p v-if="result.receiptTruncated||result.orderTruncated||result.actualOrderTruncated||result.websiteIncomplete" class="error">بخشی از اطلاعات کامل نیست؛ نتیجه نیازمند بررسی است.</p>
    <article v-for="(r,i) in result.rows" :key="'result'+i" class="result">
     <strong>{{r.row.name||r.row.code}} · {{fa(r.row.quantity)}} {{r.row.unit}}</strong>
     <p>کد تطبیق: {{r.match.code||'نامشخص'}}<span v-if="r.match.mode==='duplicate-input'"> · ردیف‌های تکراری ورودی را بررسی کنید</span></p>
     <div v-if="r.match.suggestions?.length" class="suggestions"><small>پیشنهاد نام؛ تا انتخاب شما تأیید نیست:</small><button v-for="c in r.match.suggestions" :key="c.code" type="button" @click="choose(i,c)">{{c.name}} · {{c.code}}</button></div>
     <div v-for="(title,key) in {receipt:'رسید تولید سپیدار',actualOrder:'تولید واقعی درج‌شده در سفارش سپیدار',order:'مقدار درخواستی سفارش سپیدار',website:'گزارش سایت'}" :key="key" class="source">
      <b>{{title}}:</b> {{key==='actualOrder'&&r[key].status==='exact'?'تولید واقعی در سفارش سپیدار ثبت شده؛ این داده به تنهایی رسید انبار نیست':labels[r[key].status]}}
      <div v-for="x in r[key].records" :key="x.id+'|'+x.quantity"><small>{{x.number?'سند '+fa(x.number):'شناسه '+x.id}} · {{x.name}} · {{stages[x.stage]||'مرحله نامشخص'}} · {{fa(x.quantity)}} {{x.unit}}<span v-if="x.requested!=null"> · سفارش {{fa(x.requested)}} · ضایعات عادی {{fa(x.normalWaste)}} · غیرعادی {{fa(x.abnormalWaste)}}</span><span v-if="x.status"> · {{websiteStatuses[x.status]||x.status}}</span></small></div>
     </div>
    </article>
    <template v-if="owner"><label class="verify"><input type="checkbox" v-model="confirmed"> اصل اطلاعات فایل را خواندم و فقط مستند بررسی ذخیره شود.</label><button type="button" :disabled="busy||!confirmed" @click="save">ذخیره مستند در انتظار بررسی</button></template>
   </template>
  </template>
 </details>
</template>
<style scoped>
.upload{margin:12px 0;padding:14px;border:1px solid #dfe7e4;border-radius:12px;background:white;overflow-wrap:anywhere}.upload summary{cursor:pointer;font-weight:700;color:#17665b}.upload label{display:grid;gap:4px;margin:6px 0}.scope,.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px}.row,.result{border-top:1px solid #dfe7e4;margin-top:8px;padding:8px 0}.upload input:not([type=checkbox]),.upload select,.upload button{min-height:44px;font:inherit;border:1px solid #b9d1c9;border-radius:8px;padding:6px;max-width:100%;box-sizing:border-box}.upload button{cursor:pointer;background:#edf6f1;margin:4px}.upload button:disabled{opacity:.55}.upload img{max-width:100%;max-height:70vh;object-fit:contain}.hint{font-size:.87rem;color:#76521d}.error{color:#982626}.source{padding:5px 0}.source small{display:block;color:#56746a}.suggestions{display:grid;gap:4px}.verify{display:flex!important;align-items:center;gap:8px}.upload pre{white-space:pre-wrap;max-height:180px;overflow:auto}
</style>
