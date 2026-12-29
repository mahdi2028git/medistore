<script setup>
import {computed,ref,onBeforeUnmount,onMounted} from 'vue'
import {useVisibleLiveRefresh,notifyVisibleLiveChange} from '../composables/useVisibleLiveRefresh.js'
import {solar,digits} from '../shared/saba-survey.mjs'
import {reportSheetRows,reportPdfPositionedRows,parseReportComparison} from '../shared/saba-report-upload.mjs'
import {structuredPaperText,visiblePaperTable} from '../shared/saba-paper-auto.mjs'
import {rollVariance,sumRollVariances} from '../shared/saba-roll-variance.mjs'
import {csvOrSheetPaste} from '../shared/saba-commercial-manager-inputs.mjs'
const props=defineProps({allowed:{type:Array,required:true},owner:Boolean,today:{type:String,required:true}})
const emit=defineEmits(['saved'])
const empty=()=>({name:'',code:'',quantity:'',unit:'',materials:[]})
const file=ref(null),fileHash=ref(''),imageUrl=ref(''),rawText=ref(''),originalPage=ref(null),sourcePages=ref([]),pageIndex=ref(0),date=ref(''),shop=ref(props.allowed.length===1?props.allowed[0]:''),stage=ref(''),rows=ref([empty()]),result=ref(null),busy=ref(false),error=ref(''),notice=ref(''),confirmed=ref(false)
const autoAnswers=ref({}),queue=ref([]),sourceText=ref(''),sourceMode=ref('extracted'),meta=ref({}),reviewConfirm=ref(false),reviewNote=ref(''),queueError=ref(''),queueLoading=ref(false);let queueEpoch=0
const intakeEndpoint='/api/planning/saba-paper-auto-intake'
function changed(){notifyVisibleLiveChange('production-reports')}
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d])
const stages={cut:'برش',work:'دوخت / نیمه‌ساخته',pack:'بسته‌بندی'}
const units=['عدد','ست','قطعه','جفت','برش','متر','سانتی متر','گرم','کیلوگرم']
const labels={exact:'تطبیق دقیق', 'order-only':'سفارش هم‌مقدار',ambiguous:'چند نتیجه؛ بررسی کنید',different:'اختلاف مرحله، مقدار یا واحد','not-found':'در اطلاعات موجود پیدا نشد',unresolved:'کالا را بررسی کنید'}
const websiteStatuses={approved:'تأییدشده',registered:'ثبت‌شده',pending:'در انتظار بررسی',checked:'بررسی‌شده (کاغذی)',unknown:'نامشخص'}
function invalidate(){result.value=null;confirmed.value=false;notice.value='';reviewConfirm.value=false}
const body=computed(()=>parseReportComparison({date:solar(date.value),shop:shop.value,stage:stage.value,rows:rows.value},props.today))
const pageNumber=computed(()=>originalPage.value?.page??pageIndex.value+1)
function resetPreview(){autoAnswers.value={};sourceText.value='';sourceMode.value='extracted';meta.value={};reviewConfirm.value=false;reviewNote.value='';if(imageUrl.value)URL.revokeObjectURL(imageUrl.value);imageUrl.value='';sourcePages.value=[];pageIndex.value=0;originalPage.value=null;rawText.value='';rows.value=[empty()];date.value='';stage.value='';shop.value=props.allowed.length===1?props.allowed[0]:'';invalidate()}
onBeforeUnmount(()=>{if(imageUrl.value)URL.revokeObjectURL(imageUrl.value)})
function applyParsed(parsed){if(!parsed)return false;rows.value=parsed.rows.map(r=>({...r,materials:r.materials??[]}));date.value=parsed.date||'';shop.value=props.allowed.includes(parsed.shop)?parsed.shop:props.allowed.length===1?props.allowed[0]:'';stage.value=parsed.stage||'';return true}
function loadPage(i){pageIndex.value=Number(i);invalidate();meta.value={};originalPage.value=null;rows.value=[empty()];date.value='';stage.value='';shop.value=props.allowed.length===1?props.allowed[0]:''
 const p=sourcePages.value[pageIndex.value];if(!p)return
 if(p.json){const j=p.json;originalPage.value=j;meta.value={...(p.meta??j.meta??{})};rawText.value=String(j.rawText||'').slice(0,18000);date.value=solar(j.date)||'';shop.value=props.allowed.includes(j.shop)?j.shop:'';stage.value=Object.hasOwn(stages,j.stage)?j.stage:'';rows.value=j.rows.slice(0,40).map(r=>({name:r.nameRaw??'',code:r.code??r.codeRaw??'',quantity:r.quantity??r.quantityRaw??'',unit:r.unit??r.unitRaw??'',materials:(r.materials??[]).map(m=>({...m}))}))}
 else{rawText.value=p.text.slice(0,18000);meta.value={...(p.meta??{})};const rich=visiblePaperTable(p.rows??[],props.today,p.text),plain=reportSheetRows(p.rows??[]);if(rich){date.value=rich.date||plain?.date||'';const w=rich.shop||plain?.shop;shop.value=props.allowed.includes(w)?w:props.allowed.length===1?props.allowed[0]:'';stage.value=rich.stage||plain?.stage||'';rows.value=rich.rows.map(r=>({quantityRaw:r.quantityRaw,name:r.nameRaw??'',code:r.code??r.codeRaw??'',quantity:r.quantity??r.quantityRaw??'',unit:r.unit??r.unitRaw??'',materials:r.materials??[]}))}else applyParsed(reportSheetRows(p.rows??[]))}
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
  lines.sort((a,b)=>b.y-a.y);const sheet=lines.map(r=>r.items.sort((a,b)=>b.x-a.x).map(i=>i.s));if(sheet.length)out.push({rows:reportPdfPositionedRows(lines)??sheet,text:sheet.map(r=>r.join('\t')).join('\n')});else{let extracted=null;try{const viewport=p.getViewport({scale:Math.min(1.5,1600/Math.max(p.getViewport({scale:1}).width,p.getViewport({scale:1}).height))}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;extracted=await $fetch('/api/planning/saba-paper-ocr',{method:'POST',body:{image:canvas.toDataURL('image/jpeg',.82)},retry:0,cache:'no-store'});canvas.width=canvas.height=0}catch{}out.push({rows:csvOrSheetPaste(extracted?.tsv??'')??[],text:extracted?.text||extracted?.tsv||'',ocr:true,meta:ocrMeta(extracted)})}p.cleanup()
 }return out}finally{await task.destroy()}
}
async function selectFile(e){if(busy.value)return;resetPreview();error.value='';file.value=null;fileHash.value='';const f=e.target.files?.[0];if(!f)return
 if(f.size>5000000){error.value='حجم فایل حداکثر ۵ مگابایت است.';return}
 busy.value=true
 try{file.value=f;const bytes=await f.arrayBuffer();fileHash.value=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
 if(/\.(png|jpe?g|webp)$/i.test(f.name)){imageUrl.value=URL.createObjectURL(f);sourceMode.value='image';let extracted=null;try{if(f.size<=4000000)extracted=await readPhoto(f)}catch{};rawText.value=extracted?.text||extracted?.tsv||'';const tab=csvOrSheetPaste(extracted?.tsv??'');sourcePages.value=[{text:rawText.value,rows:tab??[],meta:ocrMeta(extracted)}];loadPage(0);notice.value=extracted?.available?'متن عکس خوانده شد؛ اندازه‌ها و اعداد را بررسی کنید.':'خواندن خودکار ممکن نشد؛ اطلاعات را دستی وارد کنید.'}
 else if(/\.json$/i.test(f.name)){sourceText.value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);const rich=structuredPaperText(sourceText.value,props.today);if(rich){sourceMode.value=sourceText.value.length<=400000?'structured':'extracted';sourcePages.value=rich.map(x=>({json:x.page,meta:x.meta}));loadPage(0)}else{const j=JSON.parse(await f.text());if(!Array.isArray(j.pages)||!j.pages.length||j.pages.length>30||j.pages.some(p=>!Array.isArray(p?.rows)||!p.rows.length||p.rows.length>40))throw Error('ساختار JSON گزارش معتبر نیست.');sourcePages.value=j.pages.map(p=>({json:p}));loadPage(0)}}
 else if(/\.xlsx$/i.test(f.name)){const {default:read}=await import('read-excel-file/browser');const data=await read(f);const sheets=Array.isArray(data[0])?[{data}]:data;if(!sheets.length||sheets.length>30)throw Error('حداکثر ۳۰ برگه قابل خواندن است.');sourcePages.value=sheets.map(s=>({rows:s.data,text:s.data.map(r=>r.join('\t')).join('\n')}));loadPage(0)}
 else if(/\.(csv|tsv|txt)$/i.test(f.name)){sourceText.value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);const rich=structuredPaperText(sourceText.value,props.today);if(rich){sourceMode.value='structured';sourcePages.value=rich.map(x=>({json:x.page,meta:x.meta}));loadPage(0)}else{const t=await f.text();sourcePages.value=[{text:t.slice(0,18000),rows:csvOrSheetPaste(t)??[]}];loadPage(0)}}
 else if(/\.pdf$/i.test(f.name)){sourcePages.value=await pdfPages(bytes);loadPage(0);if(!rawText.value)notice.value='متن صفحه خوانده نشد؛ اطلاعات را دستی وارد کنید.'}
 else throw Error('فرمت فایل پشتیبانی نمی‌شود. فایل قدیمی XLS را به XLSX یا CSV تبدیل کنید.')
 await autoQueueAll()
 }catch(err){error.value=err?.message||'فایل خوانده نشد. دوباره تلاش کنید.'}finally{busy.value=false}
}

function ocrMeta(a){return {...(Number.isFinite(a?.confidence)?{ocrConfidence:a.confidence}:{}),ocrTruncated:a?.truncated===true||a?.available!==true}}
async function readPhoto(f){const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f)});return $fetch('/api/planning/saba-paper-ocr',{method:'POST',body:{image},retry:0,cache:'no-store'})}
function n(v){if(v===null||v===undefined||String(v).trim()==='')return null;const t=String(v).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/٬/g,'');return /^\d+(?:\.\d{1,6})?$/.test(t)&&Number.isFinite(Number(t))?Number(t):null}
const codeOf=v=>/^\d{7}$/.test(digits(String(v??'')).trim())?digits(String(v??'')).trim():null
const safeQty=(v,u,positive=false)=>{const a=n(v);return a!==null&&a<=1e7&&(!positive||a>0)&&(!['عدد','ست','جفت','بسته','رول'].includes(u)||Number.isSafeInteger(a))?a:null}
const materialEmpty=()=>({nameRaw:'',codeRaw:'',unit:'',net:null,waste:null})
function currentPage(){const raw=rawText.value.trim()||'متن خوانا در فایل '+file.value?.name+' پیدا نشد.'
 return {page:pageNumber.value,dateRaw:originalPage.value?.dateRaw??(date.value||null),date:solar(date.value)&&solar(date.value)<=props.today?solar(date.value):null,shop:props.allowed.includes(shop.value)?shop.value:null,stage:Object.hasOwn(stages,stage.value)?stage.value:null,rawText:raw.slice(0,18000),rows:rows.value.filter(r=>r.name||r.code||r.quantity).map(r=>({nameRaw:r.name||null,codeRaw:r.code||null,quantityRaw:r.quantityRaw??(String(r.quantity??'')||null),unitRaw:r.unit||null,code:codeOf(r.code),quantity:safeQty(r.quantity,r.unit,true),unit:r.unit||null,materials:(r.materials??[]).map(m=>({nameRaw:m.nameRaw||null,codeRaw:m.codeRaw||m.code||null,netRaw:String(m.netRaw??m.net??'')||null,wasteRaw:String(m.wasteRaw??m.waste??'')||null,unitRaw:m.unitRaw||m.unit||null,code:codeOf(m.code??m.codeRaw),net:safeQty(m.net,m.unit),waste:safeQty(m.waste,m.unit),unit:m.unit||null}))})),uncertainty:[]}
}
function lotFor(i){meta.value.lots??=[];let l=meta.value.lots.find(x=>x.row===i);if(!l){l={row:i};meta.value.lots.push(l)}return l}
function layCount(v){const t=digits(String(v??'')).trim(),m=t.match(/^(\d+)\s+(\d+)\/(\d+)$/);if(m&&Number(m[3])>0&&Number(m[2])<Number(m[3]))return Number(m[1])+Number(m[2])/Number(m[3]);if(typeof v==='number'&&Number.isFinite(v)&&v>=0)return v;return n(v)}
function normalizedLot(l){return Object.fromEntries(Object.entries(l).map(([k,v])=>[k,k==='row'?v:k==='closedWithoutRemainder'?v===true:k==='laidCount'?layCount(v):n(v)]).filter(([k,v])=>v!==null&&v!==undefined&&!(k==='reusableRemainderMeters'&&l.closedWithoutRemainder===true)))}
const rollPreviews=computed(()=>rows.value.map((r,i)=>{const l=meta.value.lots?.find(x=>x.row===i),m=r.materials.filter(x=>x.unit==='متر');return l&&m.length===1?rollVariance(normalizedLot(l),n(m[0].net),n(m[0].waste)):null}))
const rollTotals=computed(()=>sumRollVariances(rollPreviews.value))
function validMeta(){const m={...meta.value};if(Array.isArray(m.lots))m.lots=m.lots.map(normalizedLot).filter(l=>Object.keys(l).length>1);if(m.power===''||m.power===null||m.power===undefined)delete m.power;else{const p=n(m.power);if(p===null||!Number.isSafeInteger(p)||p>1440)delete m.power;else m.power=p;}if(!m.station)delete m.station;return m}
async function loadQueue(){const epoch=++queueEpoch;queueLoading.value=true;queueError.value='';try{const d=await $fetch(intakeEndpoint,{retry:0,cache:'no-store'});if(epoch===queueEpoch)queue.value=d.reports??[];return true}catch{if(epoch===queueEpoch)queueError.value='صف بررسی در دسترس نیست.';return false}finally{if(epoch===queueEpoch)queueLoading.value=false}}
onMounted(()=>{void loadQueue()})
useVisibleLiveRefresh(loadQueue,{scopes:['production-reports'],interval:60000,enabled:()=>!busy.value&&!queueLoading.value})
async function submitPage(promote=false){
 const page=currentPage(),mode=promote?'manual-confirmed':sourcePages.value[pageIndex.value]?.ocr?'image':sourceMode.value
 const data=await $fetch(intakeEndpoint,{method:'POST',body:{sourceSha256:fileHash.value,sourceName:file.value.name,page,meta:validMeta(),mode,...(promote?{confirmed:true,reviewNote:reviewNote.value}:mode==='structured'?{sourceText:sourceText.value}: {})},retry:0,cache:'no-store'})
 autoAnswers.value={...autoAnswers.value,[page.page]:data};return data
}
async function autoQueueAll(){
 const count=Math.max(1,sourcePages.value.length),answers=[]
 for(let i=0;i<count;i++){if(sourcePages.value.length)loadPage(i);try{answers.push(await submitPage())}catch{error.value='ممکن است بعضی صفحات ذخیره نشده باشند. همان فایل را دوباره انتخاب کنید.'}}
 if(sourcePages.value.length)loadPage(0)
 if(answers.length){const native=answers.filter(x=>x.status==='native-pending').length;notice.value=fa(native)+' گزارش آماده تأیید؛ '+fa(answers.length-native)+' صفحه در صف بررسی. تولید و انبار هنوز تغییر نکرده‌اند.';await loadQueue();emit('saved');changed()}
}
async function promoteCurrent(){if(!reviewConfirm.value||reviewNote.value.trim().length<3||busy.value)return;busy.value=true;error.value='';try{const data=await submitPage(true);notice.value=data.status==='native-pending'?'گزارش برای تأیید تولید ثبت شد.':'هنوز قابل ثبت نیست؛ علت‌ها را بررسی کنید.';await loadQueue();if(data.status==='native-pending'){emit('saved');changed()}}catch{error.value='ثبت گزارش انجام نشد. مقادیر و دسترسی را بررسی کنید.'}finally{busy.value=false}}
function openQueued(q){if(busy.value||!q.original)return;resetPreview();file.value={name:q.sourceName};fileHash.value=q.sourceSha256;sourceMode.value='manual';sourcePages.value=[{json:q.mapped??q.original,meta:q.meta??{}}];loadPage(0);autoAnswers.value={[q.page]:{status:q.status,reasons:q.reason,calculations:q.calculations}}}
const autoResult=computed(()=>autoAnswers.value[pageNumber.value]??null)

function choose(i,c){rows.value[i]={...rows.value[i],code:c.code,name:c.name};invalidate()}
async function compare(){if(!body.value||!file.value||busy.value)return;error.value='';busy.value=true;confirmed.value=false;const request=body.value,signature=JSON.stringify(request);try{const answer=await $fetch('/api/planning/saba-report-upload-compare',{method:'POST',body:request,retry:0,cache:'no-store'});if(signature===JSON.stringify(body.value))result.value=answer}catch{error.value='تطبیق انجام نشد. تاریخ و دسترسی را بررسی کنید.'}finally{busy.value=false}}
async function save(){if(!props.owner||!confirmed.value||!body.value||!fileHash.value||!result.value||busy.value)return;busy.value=true;error.value='';try{
 const cur=body.value,raw=rawText.value.trim()||cur.rows.map(r=>[r.name,r.code,r.quantity,r.unit].join(' | ')).join('\n')
 const p={page:pageNumber.value,dateRaw:originalPage.value?.dateRaw??date.value,date:cur.date,shop:cur.shop,stage:cur.stage,rawText:raw.slice(0,18000),rows:cur.rows.map((r,i)=>{
  const prior=originalPage.value?.rows?.[i],match=result.value.rows[i]?.match?.code
  const materials=(prior?.materials??[]).map(m=>({nameRaw:m.nameRaw??null,codeRaw:m.codeRaw??null,netRaw:m.netRaw??null,wasteRaw:m.wasteRaw??null,unitRaw:m.unitRaw??null,code:m.code??null,net:m.net??null,waste:m.waste??null,unit:m.unit??null}))
  return {nameRaw:prior?.nameRaw??r.name??null,codeRaw:prior?.codeRaw??r.code??null,quantityRaw:prior?.quantityRaw??String(rows.value[i].quantity),unitRaw:prior?.unitRaw??r.unit,code:match??null,quantity:r.quantity,unit:r.unit,materials}
 }),uncertainty:['فقط برای بررسی؛ تولید قطعی یا ثبت سپیدار نیست.']}
 const response=await $fetch('/api/planning/saba-paper-reports',{method:'POST',body:{sourceSha256:fileHash.value,sourceName:file.value.name,pages:[p]},retry:0,cache:'no-store'})
 if(response.productionEffect!==false)throw Error();notice.value=response.inserted?'گزارش برای بررسی ذخیره شد. تولید و انبار تغییر نکردند.':'این صفحه قبلاً ذخیره شده است.';emit('saved');changed()
 }catch(e){error.value=e?.statusCode===409?'این صفحه قبلاً با اطلاعات دیگری ثبت شده است. اصل گزارش حفظ شد.':'ذخیره انجام نشد.'}finally{busy.value=false}}
</script>
<template>
 <details class="upload" dir="rtl">
  <summary>بارگذاری و ثبت هوشمند گزارش تولید</summary>
  <p>فایل یا عکس گزارش را انتخاب کنید. اطلاعات قابل‌خواندن محاسبه و ذخیره می‌شود؛ موارد مبهم برای بررسی می‌مانند.</p>
  <label>فایل گزارش <input type="file" accept=".json,.csv,.tsv,.txt,.xlsx,.pdf,.png,.jpg,.jpeg,.webp" :disabled="busy" @change="selectFile"></label>
  <p class="hint">اکسل یا CSV: نام یا کد کالا، تعداد واقعی و واحد را وارد کنید. تاریخ، کارگاه و مرحله اختیاری‌اند. متن و جدول عکس با خواندن خودکار پیشنهاد می‌شوند و ممکن است اشتباه باشند؛ اعداد را با اصل فرم بررسی کنید. PDF اسکن‌شده هم پیشنهاد خواندن خودکار دارد. اصل عکس ذخیره نمی‌شود؛ متن و مقادیر برای بررسی می‌مانند.</p>
  <p v-if="error" role="alert" class="error">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
  <template v-if="file">
   <label v-if="sourcePages.length>1">صفحه / برگه<select :value="pageIndex" :disabled="busy" @change="loadPage($event.target.value)"><option v-for="(_,i) in sourcePages" :key="i" :value="i">{{fa(i+1)}}</option></select></label>
   <img v-if="imageUrl" :src="imageUrl" alt="تصویر گزارش">
   <details v-if="rawText"><summary>متن فایل</summary><pre>{{rawText}}</pre></details>
   <div class="scope" @input="invalidate">
    <label>تاریخ شمسی<input v-model="date" placeholder="۱۴۰۵/۱۰/۰۵" dir="ltr"></label>
    <label>کارگاه<select v-model="shop"><option value="">انتخاب کنید</option><option v-for="w in allowed" :key="w" :value="w">{{fa(w)}}</option></select></label>
    <label>مرحله<select v-model="stage"><option value="">انتخاب کنید</option><option v-for="(n,k) in stages" :key="k" :value="k">{{n}}</option></select></label>
   </div>
   <article v-for="(r,i) in rows" :key="i" class="row" @input="invalidate">
    <label>نام کالا<input v-model="r.name" maxlength="250"></label>
    <label>کد کالا (در صورت وجود)<input v-model="r.code" maxlength="7" inputmode="numeric"></label>
    <label>تعداد واقعی<input v-model="r.quantity" inputmode="decimal"></label>
    <label>واحد<select v-model="r.unit"><option value="">نامشخص</option><option v-for="u in units" :key="u" :value="u">{{u}}</option></select></label>
    <button v-if="!r.unit&&autoResult?.calculations?.rows?.find(x=>x.row===i+1)?.suggestedUnit" type="button" @click="r.unit=autoResult.calculations.rows.find(x=>x.row===i+1).suggestedUnit;invalidate()">واحد پیشنهادی: {{autoResult.calculations.rows.find(x=>x.row===i+1).suggestedUnit}} (تأیید)</button>
    <details class="scope"><summary>مواد مصرفی و ضایعات</summary><article v-for="(m,j) in r.materials" :key="j" class="row"><label>نام ماده<input v-model="m.nameRaw"></label><label>کد ماده<input v-model="m.code" maxlength="7" inputmode="numeric"></label><label>واحد<select v-model="m.unit"><option value="">انتخاب کنید</option><option v-for="u in units" :key="u">{{u}}</option></select></label><label>مصرف مفید<input v-model="m.net" inputmode="decimal"></label><label>ضایعات واقعی<input v-model="m.waste" inputmode="decimal"></label><button type="button" @click="r.materials.splice(j,1);invalidate()">حذف ماده</button></article><button type="button" @click="r.materials.push(materialEmpty());invalidate()">افزودن ماده</button></details>
    <details v-if="stage==='cut'&&autoResult?.status==='pending'" class="scope"><summary>جزئیات قد و طاقه (اختیاری)</summary><button type="button" v-if="!meta.lots?.some(x=>x.row===i)" @click="lotFor(i)">افزودن جزئیات این سری</button><template v-else><label>طول قد (متر)<input v-model="lotFor(i).laidLengthMeters" inputmode="decimal"></label><label>تعداد قد<input v-model="lotFor(i).laidCount" inputmode="decimal"></label><label>تعداد طاقه<input v-model="lotFor(i).rollCount" inputmode="numeric"></label><label>طول اسمی طاقه (متر)<input v-model="lotFor(i).rollLengthMeters" inputmode="decimal"></label><label><input type="checkbox" v-model="lotFor(i).closedWithoutRemainder"> طاقه‌ها تمام شده و پارچه سالم برگشتی ندارند</label><label v-if="!lotFor(i).closedWithoutRemainder">باقی‌مانده سالم (اگر معلوم است، متر)<input v-model="lotFor(i).reusableRemainderMeters" inputmode="decimal"></label><div v-if="rollPreviews[i]" class="hint"><div v-if="rollPreviews[i].laidMeters!==null">مصرف از تعداد قد: {{fa(rollPreviews[i].laidMeters)}} متر</div><div v-if="rollPreviews[i].grossMeters!==null">جمع مصرف و ضایعات واقعی: {{fa(rollPreviews[i].grossMeters)}} متر</div><div v-if="rollPreviews[i].shortfallMeters!==null">کسری برآوردی طاقه: {{fa(rollPreviews[i].shortfallMeters)}} متر (جدا از ضایعات)</div><div v-else-if="rollPreviews[i].unaccountedMeters!==null">اختلاف با متراژ اسمی: {{fa(rollPreviews[i].unaccountedMeters)}} متر؛ کسری قطعی نیست.</div><div v-if="rollPreviews[i].overageMeters!==null">متراژ واقعی و باقی‌مانده {{fa(rollPreviews[i].overageMeters)}} متر بیشتر از مقدار اسمی است.</div></div></template></details>
    <button v-if="rows.length>1&&(!originalPage||autoResult?.status==='pending')" type="button" :disabled="busy" @click="rows.splice(i,1);meta.lots=[];invalidate()">حذف ردیف</button>
   </article>
   <button type="button" :disabled="busy||rows.length>=40||!!originalPage&&autoResult?.status!=='pending'" @click="rows.push(empty());invalidate()">افزودن ردیف</button>
   <p v-if="stage==='cut'&&rollTotals" class="hint">جمع طاقه‌ها: {{fa(rollTotals.nominalMeters)}} متر؛ جمع مصرف و ضایعات: {{fa(rollTotals.grossMeters)}} متر؛ <template v-if="rollTotals.shortfallMeters!==null">کسری برآوردی: {{fa(rollTotals.shortfallMeters)}} متر</template><template v-else>اختلاف اسمی: {{fa(rollTotals.unaccountedMeters)}} متر (کسری قطعی نیست)</template></p><section v-if="autoResult" class="row"><strong>{{autoResult.status==='native-pending'?'ثبت شد؛ در انتظار تأیید تولید':'در صف بررسی'}}</strong><div v-for="r in autoResult.reasons??[]" :key="r" class="error">{{r}}</div><div v-for="c in autoResult.calculations?.totals??[]" :key="c.code+'-'+c.materialCode">کالا {{fa(c.code)}}: تولید {{fa(c.quantity)}}، مصرف {{fa(c.net)}} متر، ضایعات {{fa(c.waste)}} متر، جمع {{fa(c.gross)}} متر، معادل سفارش {{fa(c.orderEquivalent)}}، معادل ضایعات {{fa(c.wasteEquivalent)}}</div></section>
   <template v-if="autoResult?.status==='pending'"><div class="scope"><label>قطعی برق (دقیقه)<input v-model="meta.power" inputmode="numeric"></label><label>ایستگاه<select v-model="meta.station"><option value="">در صورت نیاز انتخاب کنید</option><option value="11">برش البسه</option><option value="12">چرخ‌کاری البسه</option><option value="13">بسته‌بندی البسه کارگاه ۱</option><option value="13-W2">بسته‌بندی البسه کارگاه ۲</option><option value="21">برش کیف</option><option value="22">بسته‌بندی کیف</option><option value="31">برش و گلدوزی</option><option value="32">دوخت</option><option value="33">اتو و بسته‌بندی</option><option value="41">رول ملحفه</option></select></label></div><label>یادداشت بررسی<input v-model="reviewNote" maxlength="500" placeholder="علت اختلاف یا تأیید مقادیر"></label><label><input type="checkbox" v-model="reviewConfirm"> همه مقادیر را با اصل گزارش بررسی کردم.</label><button type="button" :disabled="busy||!reviewConfirm||reviewNote.trim().length<3" @click="promoteCurrent">ثبت گزارش برای تأیید تولید</button></template>
   <button type="button" :disabled="busy||!body" @click="compare">{{busy?'در حال بررسی…':'تطبیق با ثبت‌های قبلی'}}</button>
   <template v-if="result">
    <p class="hint">سپیدار: آخرین رسید {{fa(result.receiptCoverage?.lastDate)}}؛ آخرین سفارش {{fa(result.orderCoverage?.lastDate)}}؛ تاریخ مرجع داده سفارش {{fa(result.orderCoverage?.asOf)}}. پیدا نشدن در اطلاعات موجود، به معنی ثبت نشدن قطعی در سپیدار نیست.</p>
    <p v-if="result.receiptTruncated||result.orderTruncated||result.actualOrderTruncated||result.websiteIncomplete" class="error">بخشی از اطلاعات کامل نیست؛ نتیجه نیازمند بررسی است.</p>
    <article v-for="(r,i) in result.rows" :key="'result'+i" class="result">
     <strong>{{r.row.name||r.row.code}} · {{fa(r.row.quantity)}} {{r.row.unit}}</strong>
     <p>کد تطبیق: {{r.match.code||'نامشخص'}}<span v-if="r.match.mode==='duplicate-input'"> · ردیف‌های تکراری را بررسی کنید</span></p>
     <div v-if="r.match.suggestions?.length" class="suggestions"><small>کالاهای پیشنهادی (انتخاب کنید):</small><button v-for="c in r.match.suggestions" :key="c.code" type="button" @click="choose(i,c)">{{c.name}} · {{c.code}}</button></div>
     <div v-for="(title,key) in {receipt:'رسید تولید سپیدار',actualOrder:'تولید واقعی در سند سفارش',order:'مقدار سفارش سپیدار',website:'گزارش سایت'}" :key="key" class="source">
      <b>{{title}}:</b> {{key==='actualOrder'&&r[key].status==='exact'?'تولید در سند سفارش ثبت شده است؛ این مدرک به‌تنهایی رسید انبار را تأیید نمی‌کند.':labels[r[key].status]}}
      <div v-for="x in r[key].records" :key="x.id+'|'+x.quantity"><small>{{x.number?'سند '+fa(x.number):'شناسه '+x.id}} · {{x.name}} · {{stages[x.stage]||'مرحله نامشخص'}} · {{fa(x.quantity)}} {{x.unit}}<span v-if="x.requested!=null"> · سفارش {{fa(x.requested)}} · ضایعات عادی {{fa(x.normalWaste)}} · غیرعادی {{fa(x.abnormalWaste)}}</span><span v-if="x.status"> · {{websiteStatuses[x.status]||x.status}}</span></small></div>
     </div>
    </article>
    <template v-if="owner&&!autoResult"><label class="verify"><input type="checkbox" v-model="confirmed"> اصل گزارش را بررسی کردم. فقط برای بررسی ذخیره شود.</label><button type="button" :disabled="busy||!confirmed" @click="save">ذخیره برای بررسی</button></template>
   </template>
  </template>
  <h3>صف بررسی گزارش‌ها</h3><p v-if="queueError" class="error">{{queueError}}</p><p v-else-if="!queue.length">گزارشی در صف نیست.</p><article v-for="q in queue" :key="q.sourceSha256+':'+q.page" class="row"><strong>{{q.sourceName}} · صفحه {{fa(q.page)}} · {{q.status==='native-pending'?'آماده تأیید':'نیازمند بررسی'}}</strong><small v-for="r in q.reason" :key="r">{{r}}</small><button v-if="q.status==='pending'" type="button" :disabled="busy" @click="openQueued(q)">باز کردن گزارش</button></article>
 </details>
</template>
<style scoped>
.upload{margin:12px 0;padding:14px;border:1px solid #dfe7e4;border-radius:12px;background:white;overflow-wrap:anywhere}.upload summary{cursor:pointer;font-weight:700;color:#17665b}.upload label{display:grid;gap:4px;margin:6px 0}.scope,.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px}.row,.result{border-top:1px solid #dfe7e4;margin-top:8px;padding:8px 0}.upload input:not([type=checkbox]),.upload select,.upload button{min-height:44px;font:inherit;border:1px solid #b9d1c9;border-radius:8px;padding:6px;max-width:100%;box-sizing:border-box}.upload button{cursor:pointer;background:#edf6f1;margin:4px}.upload button:disabled{opacity:.55}.upload img{max-width:100%;max-height:70vh;object-fit:contain}.hint{font-size:.87rem;color:#76521d}.error{color:#982626}.source{padding:5px 0}.source small{display:block;color:#56746a}.suggestions{display:grid;gap:4px}.verify{display:flex!important;align-items:center;gap:8px}.upload pre{white-space:pre-wrap;max-height:180px;overflow:auto}
</style>

