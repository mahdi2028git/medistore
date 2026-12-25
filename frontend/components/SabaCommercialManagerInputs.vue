<script setup>
import {computed,ref,watch} from 'vue'
import {csvOrSheetPaste,readWarehouseRows,requiredRecipeCodes,stockRequirements,makeManagerContext,inputKey} from '../shared/saba-commercial-manager-inputs.mjs'
const props=defineProps({month:{type:String,required:true},shop:{type:String,required:true},pendingRequest:{type:Object,default:null}})
const emit=defineEmits(['prepared','invalidate'])
const source=ref(null),busy=ref(false),message=ref(''),paste=ref(''),cut=ref(''),finalProduct=ref(''),draft=ref(null),closure=ref('')
const required=computed(()=>draft.value?requiredRecipeCodes(source.value,draft.value.routes,[...draft.value.extraCuts,...draft.value.extraProducts]):[])
const stockNeeds=computed(()=>draft.value?stockRequirements(source.value,draft.value.routes,[...draft.value.extraCuts,...draft.value.extraProducts]):[])
const warehouses=computed(()=>[...new Map((source.value?.reference?.rows||[]).map(r=>[r.warehouse,{code:r.warehouse,name:r.warehouseName}])).values()])
const cutOptions=computed(()=>source.value?.goods.filter(g=>g.variants.some(f=>f.stage==='برش')&&!required.value.some(r=>r.code===g.code))||[])
const finalOptions=computed(()=>source.value?.finalProducts?.filter(g=>g.hasFormula&&!required.value.some(r=>r.code===g.code))||[])
const routeFor=code=>draft.value?.routes.find(x=>x.code===code)
const variantFor=code=>required.value.find(x=>x.code===code)?.variant
const refFor=s=>source.value?.reference?.rows.filter(r=>r.code===s.code&&r.warehouse===s.warehouse)||[]
const f=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:6}).format(n)
const sourceLabel=x=>x?.reference?.through?'سوابق اسناد تا '+x.reference.through:'مرجع تاریخی موجود نیست'
function newRoute(g){const f=g?.variants.length===1?g.variants[0]:null;return {code:g?.code,formulaKey:f?.key||'',warehouse:'',resource:'',minimum:'',maximum:'',dailyTarget:'',workerDailyRate:'',buffer:'',materials:(f?.materials||[]).map(m=>({code:m.code,warehouse:''}))}}
function refreshRoutes(){
 if(!draft.value)return
 // Add only needed routes; no automatic warehouse assignment, no default
 // production capacity. Exact singleton formula can be displayed preselected.
 for(let rounds=0;rounds<200;rounds++){let changed=false
  for(const item of requiredRecipeCodes(source.value,draft.value.routes,[...draft.value.extraCuts,...draft.value.extraProducts])){if(!draft.value.routes.some(r=>r.code===item.code)&&item.good){draft.value.routes.push(newRoute(item.good));changed=true}}
  if(!changed)break
 }
}
async function load(){
 busy.value=true;message.value='';emit('invalidate');source.value=null;draft.value=null;paste.value='';cut.value='';finalProduct.value='';closure.value=''
 try{const x=await $fetch('/api/admin/saba-commercial-inputs',{query:{workshop:props.shop,month:props.month,...(props.pendingRequest?{pendingId:props.pendingRequest.id,pendingRevision:props.pendingRequest.revision,pendingDue:props.pendingRequest.due}:{})},cache:'no-store',retry:0});if(x.shop!==props.shop||x.month!==props.month)throw Error('scope');source.value=x;draft.value={shop:x.shop,asOf:x.asOf,stockSource:'',capacitySource:'',fulfillmentSource:'',confirmed:false,routes:[],stock:[],fulfilled:x.orders.map(r=>({id:r.id,quantity:''})),extraCuts:[],extraProducts:[],closed:[]};refreshRoutes()}
 catch(e){message.value=e.data?.statusMessage||'فرمول و سفارش‌ها دریافت نشد؛ دوباره تلاش کنید.'}finally{busy.value=false}
}
watch(()=>[props.month,props.shop,props.pendingRequest?.id,props.pendingRequest?.revision,props.pendingRequest?.due],()=>{source.value=null;draft.value=null;emit('invalidate')})
watch(draft,()=>emit('invalidate'),{deep:true})
function selectVariant(route){
 const f=source.value.goods.find(g=>g.code===route.code)?.variants.find(v=>v.key===route.formulaKey),old=route.materials
 route.materials=(f?.materials||[]).map(m=>({code:m.code,warehouse:old.find(x=>x.code===m.code)?.warehouse||''}));refreshRoutes()
}
function addCut(){if(cut.value&&!draft.value.extraCuts.includes(cut.value)){draft.value.extraCuts.push(cut.value);refreshRoutes();cut.value=''}}
function addFinalProduct(){if(finalProduct.value&&!draft.value.extraProducts.includes(finalProduct.value)){draft.value.extraProducts.push(finalProduct.value);refreshRoutes();finalProduct.value=''}}
function addAllFinalProducts(){for(const g of finalOptions.value)if(!draft.value.extraProducts.includes(g.code))draft.value.extraProducts.push(g.code);refreshRoutes()}
function dropFinalProduct(c){draft.value.extraProducts=draft.value.extraProducts.filter(x=>x!==c)}
function dropCut(c){draft.value.extraCuts=draft.value.extraCuts.filter(x=>x!==c)}
function addClosure(){if(closure.value&&!draft.value.closed.includes(closure.value)){draft.value.closed.push(closure.value);closure.value=''}}
function linkComponentWarehouses(){for(const r of draft.value.routes)for(const m of r.materials){const component=routeFor(m.code);if(component?.warehouse)m.warehouse=component.warehouse}message.value='انبار قطعات ساخته‌شده با مسیر تولیدشان تطبیق داده شد؛ مواد خام را جدا انتخاب کنید.'}
function addMissingStock(){
 for(const n of stockNeeds.value){const k=inputKey(n.warehouse,n.code,n.unit);if(!draft.value.stock.some(x=>inputKey(x.warehouse,x.code,x.unit)===k))draft.value.stock.push({...n,free:''})}
 message.value='ردیف‌های لازم اضافه شدند. مقدار خالی مجهول است؛ صفر فقط پس از بررسی انبار.'
}
function importRows(rows){const r=readWarehouseRows(rows)
 if(!r.ok){message.value='ورود فایل انجام نشد: '+r.reason+(r.row?' · ردیف '+r.row:'')+'؛ ستون‌ها انبار، کد کالا، واحد، موجودی آزاد و مقدار عددی باشند.';return}
 // Import only the required scoped stock rows; unmatched reference stays out.
 const needed=stockNeeds.value,parsed=new Map(r.rows.map(x=>[inputKey(x.warehouse,x.code,x.unit),x]))
 if(!needed.length){message.value='ابتدا مسیر و انبار هر کالا/ماده را تعیین کنید.';return}
 let imported=0;for(const n of needed){const x=parsed.get(inputKey(n.warehouse,n.code,n.unit));if(!x)continue;const row=draft.value.stock.find(y=>inputKey(y.warehouse,y.code,y.unit)===inputKey(n.warehouse,n.code,n.unit));if(row)row.free=x.free;else draft.value.stock.push({...n,free:x.free});imported++}
 addMissingStock();message.value=imported+' ردیف مطابق انبار/کد/واحد وارد شد؛ موارد نامطابق یا خالی را بررسی کنید. ورود فایل به معنی تأیید موجودی آزاد نیست.'
}
function fromPaste(){importRows(csvOrSheetPaste(paste.value))}
async function fromFile(e){const file=e.target.files?.[0];if(!file||file.size>5000000){message.value='فایل نامعتبر یا بیش از حد مجاز.';return}
 try{if(/\.xlsx$/i.test(file.name)){const {default:read}=await import('read-excel-file/browser');importRows(await read(file))}else if(/\.(csv|tsv|txt)$/i.test(file.name)){importRows(csvOrSheetPaste(await file.text()))}else message.value='برای فایل قدیمی .xls، چهار ستون را از Excel کپی کنید یا با فرمت xlsx ذخیره کنید.'}catch{message.value='فایل خوانده نشد؛ قالب چهارستونه را استفاده کنید.'}}
function templateFile(){const rows=[['انبار','کد کالا','واحد','موجودی آزاد'],...stockNeeds.value.map(r=>[r.warehouse,r.code,r.unit,''])];const escape=s=>'"'+String(s??'').replace(/"/g,'""')+'"';const csv='\ufeff'+rows.map(r=>r.map(escape).join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='warehouse-free-stock-'+props.shop+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function prepare(){message.value='';const keep=new Set(stockNeeds.value.map(r=>inputKey(r.warehouse,r.code,r.unit))),r=makeManagerContext(source.value,{...draft.value,stock:draft.value.stock.filter(x=>keep.has(inputKey(x.warehouse,x.code,x.unit)))})
 if(!r.ok){const [reason,code]=r.reason.split(':');const labels={ 'manager-confirmation-required':'تأیید مدیر لازم است','route-required':'فرمول، انبار یا ایستگاه مشترک تعیین نشده','rate-required':'حداقل، هدف و حداکثر معتبر نیست','worker-rate-invalid':'نرخ تأییدشده هر نفر باید مثبت و از ظرفیت کل بیشتر نباشد','final-product-invalid':'محصول نهایی با فرمول معتبر انتخاب نشده','material-warehouse-required':'انبار ماده/قطعه تعیین یا تطبیق نشده','buffer-required':'ذخیره برش تعیین نشده','stock-required':'موجودی آزاد تعیین نشده','duplicate-stock-row':'مانده انبار تکراری است','fulfillment-required':'مقدار تخصیص واقعی سفارش تعیین نشده','invalid-confirmed-input':'مشخصات و منابع ورودی کامل نیست'};message.value=(labels[reason]||reason)+(code?' · '+code:'');emit('invalidate');return}
 emit('prepared',r.context);message.value='مبنای محاسبه آماده است؛ اکنون آزمون برنامه را بزنید. هیچ موجودی یا گزارش واقعی ثبت نشده.'
}
</script>
<template>
 <section class="input-panel">
  <button type="button" class="secondary" :disabled="busy" @click="load">{{busy?'در حال دریافت…':'آماده‌سازی فرم مبنای تولید'}}</button>
  <p v-if="message" role="status" class="hint">{{message}}</p>
  <template v-if="draft&&source">
   <p>کارگاه {{shop}} · تاریخ بررسی {{source.asOf}} · فرمول: {{source.bomFile}}</p>
   <datalist id="commercial-warehouse-codes"><option v-for="w in warehouses" :key="w.code" :value="w.code">{{w.name}}</option></datalist>
   <h4>۱. فرمول، مسیر کارگاه و ظرفیت روزانه</h4><p v-if="source.candidates?.length" class="hint">کالاهای درخواست در انتظار، فقط برای بررسی ظرفیت آمده‌اند؛ تا تأیید بازرگانی هیچ مقدار تقاضای قطعی اضافه نمی‌شود.</p>
   <p>کالاهای سفارش قطعی خودکار آمده‌اند. فرمول انتخابی اجزای لازم را اضافه می‌کند. ظرفیت منابع مشترک یک بار استفاده می‌شود؛ برای یک ایستگاه مشترک همان نام را وارد کنید. حداقل/هدف/حداکثر فقط نرخ همان کالا در همان ایستگاه است.</p>
   <div class="line"><label>ذخیرهٔ برش کالاهای دیگر<select v-model="cut"><option value="">انتخاب…</option><option v-for="g in cutOptions" :value="g.code" :key="g.code">{{g.name}}</option></select></label><button type="button" :disabled="!cut" @click="addCut">افزودن برش</button></div>
   <button v-for="c in draft.extraCuts" type="button" class="secondary" :key="c" @click="dropCut(c)">حذف {{source.goods.find(g=>g.code===c)?.name||c}} از ذخیره مستقل</button>
   <div class="line"><label>محصول نهایی برای سنجش ظرفیت پایان ماه (بدون ایجاد سفارش)<select v-model="finalProduct"><option value="">انتخاب…</option><option v-for="g in finalOptions" :value="g.code" :key="g.code">{{g.name}}</option></select></label><button type="button" :disabled="!finalProduct" @click="addFinalProduct">افزودن محصول</button><button type="button" class="secondary" :disabled="!finalOptions.length" @click="addAllFinalProducts">افزودن همه محصولات دارای فرمول</button></div><p v-if="!source.finalProducts?.length" class="hint">فهرست محصولات نهایی هنوز تأیید نشده؛ ظرفیت نامعلوم است.</p><p v-for="g in (source.finalProducts||[]).filter(p=>!p.hasFormula)" :key="g.code" class="hint">{{g.name}}: فرمول نهایی موجود نیست؛ ظرفیت نامعلوم.</p><button v-for="c in draft.extraProducts" type="button" class="secondary" :key="'final'+c" @click="dropFinalProduct(c)">حذف {{source.goods.find(g=>g.code===c)?.name||c}} از سناریو</button>
   <article v-for="item in required" :key="item.code" class="item">
    <strong>{{item.good?.name||item.code}}</strong><span> · {{item.code}}</span>
    <p v-if="!item.good?.variants.length" class="hint">فرمول معتبر برای این کالا موجود نیست؛ وعده تولید ممکن نیست.</p>
    <template v-else-if="routeFor(item.code)">
     <div class="grid"><label>فرمول<select v-model="routeFor(item.code).formulaKey" @change="selectVariant(routeFor(item.code))"><option value="">انتخاب فرمول دقیق</option><option v-for="f in item.good.variants" :key="f.key" :value="f.key">{{f.label}} · {{f.stage}}</option></select></label><label>کد انبار خروجی<input v-model.trim="routeFor(item.code).warehouse" list="commercial-warehouse-codes" placeholder="کد یا نام ثابت"></label><label>ایستگاه مشترک / منبع<input v-model.trim="routeFor(item.code).resource" placeholder="مثلاً خط برش ۱"></label><label>حداقل ظرفیت<input v-model="routeFor(item.code).minimum" inputmode="numeric" placeholder="تعداد"></label><label>هدف مدیر<input v-model="routeFor(item.code).dailyTarget" inputmode="numeric" placeholder="تعداد"></label><label>حداکثر ظرفیت<input v-model="routeFor(item.code).maximum" inputmode="numeric" placeholder="تعداد"></label><label>نرخ تأییدشده هر نفر در روز (اختیاری)<input v-model="routeFor(item.code).workerDailyRate" inputmode="numeric" placeholder="نامعلوم"></label><label v-if="item.variant?.stage==='برش'">ذخیره برش ماه آینده<input v-model="routeFor(item.code).buffer" inputmode="numeric" placeholder="صفر فقط اگر لازم نیست"></label></div>
     <p v-if="item.variant">فرمول برای {{f(item.variant.output)}} {{item.good.unit}}</p>
     <div class="line material" v-for="m in item.variant?.materials||[]" :key="m.code"><span>{{m.name}} · {{f(m.quantity)}} {{m.unit}}</span><label>انبار برداشت<input v-model.trim="routeFor(item.code).materials.find(x=>x.code===m.code).warehouse" list="commercial-warehouse-codes"></label></div>
    </template>
   </article>
   <button type="button" class="secondary" @click="linkComponentWarehouses">همسان‌سازی انبار قطعات با مسیر تولید</button>
   <p class="hint">نرخ هر نفر فقط زمانی وارد شود که بر اساس اندازه‌گیری معتبر و تقسیم‌پذیری کار تأیید شده باشد؛ در غیر این صورت نیروی لازم نامعلوم می‌ماند.</p><label>منبع نرخ‌ها و منابع مشترک<input v-model.trim="draft.capacitySource" placeholder="سند تاریخ‌دار / تأیید سرپرست"></label>
   <h4>۲. موجودی آزاد فعلی هر انبار</h4>
   <p>مانده‌های تاریخی صرفاً مرجع‌اند: {{sourceLabel(source)}}. مانده آزاد فعلی باید پس از رزرو، توقف و تعهدهای خارج از این برنامه بررسی شود. مقادیر مرجع هرگز خودکار وارد مانده آزاد نمی‌شوند.</p><p v-if="source.reference?.reconciliation" class="hint">مرجع تاریخی: {{f(source.reference.reconciliation.matched)}} کد تطبیق مجموع، {{f(source.reference.reconciliation.disagreed)}} مغایرت، {{f(source.reference.reconciliation.kardexOnly)}} کد فقط در کاردکس (انبار نامعلوم). تاریخ استخراج و مانده آزاد فعلی تأیید نشده است.</p>
   <div class="line"><button type="button" @click="addMissingStock">ایجاد فهرست مانده لازم</button><button type="button" class="secondary" :disabled="!stockNeeds.length" @click="templateFile">قالب CSV</button><label>ورود فایل CSV / XLSX<input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" @change="fromFile"></label></div>
   <details><summary>کپی چهار ستون از Excel / فایل قدیمی XLS</summary><p>ستون‌ها: انبار، کد کالا، واحد، موجودی آزاد. کد انبار و واحد باید با مسیر انتخابی یکسان باشند.</p><textarea v-model="paste" rows="4" placeholder="انبار&#9;کد کالا&#9;واحد&#9;موجودی آزاد"></textarea><button type="button" @click="fromPaste">ورود ردیف‌ها</button></details>
   <article v-for="r in draft.stock" :key="inputKey(r.warehouse,r.code,r.unit)" class="item line"><span><strong>{{r.name||r.code}}</strong> · {{r.warehouse}} · {{r.unit}}<small v-for="(h,i) in refFor(r)" :key="i">مرجع تاریخی: {{f(h.balance)}} {{h.unit}} · {{h.reconciled?'با جمع تطبیق دارد؛ آزاد فعلی نیست':'مغایرت/نامعلوم؛ نیازمند تطبیق'}}</small></span><label>مانده آزاد تأییدشده<input v-model="r.free" inputmode="decimal" placeholder="نامعلوم"></label></article>
   <label>منبع مانده آزاد امروز<input v-model.trim="draft.stockSource" placeholder="گزارش انبار و تأیید مسئول"></label>
   <h4>۳. تخصیص واقعی سفارش و تعطیلی شرکت</h4>
   <p>فقط مقدار تکمیل‌شدهٔ تخصیص‌یافته به همین سفارش‌ها. گزارش عمومی تولید به‌خودی‌خود سفارش را تحویل‌شده نمی‌کند. صفر را فقط اگر چیزی تخصیص نیافته ثبت کنید.</p>
   <article v-for="o in source.orders" class="item line" :key="o.id"><span>{{o.name}} · {{f(o.quantity)}} {{o.unit}} · موعد {{o.dueDate}}</span><label>تعداد تخصیص واقعی<input v-model="draft.fulfilled.find(x=>x.id===o.id).quantity" inputmode="numeric" placeholder="نامعلوم"></label></article>
   <label>منبع تخصیص واقعی<input v-model.trim="draft.fulfillmentSource" placeholder="سند گزارش یا تأیید مدیر"></label>
   <div class="line"><label>تعطیلی اضافه شرکت (شمسی YYYY/MM/DD)<input v-model.trim="closure" placeholder="1405/10/15"></label><button type="button" @click="addClosure">افزودن</button><button v-for="c in draft.closed" :key="c" type="button" class="secondary" @click="draft.closed=draft.closed.filter(x=>x!==c)">{{c}} ×</button></div>
   <label class="confirm"><input type="checkbox" v-model="draft.confirmed">تمام مانده‌ها، مسیرها، فرمول، نرخ ظرفیت و تخصیص مربوط به تاریخ بررسی {{source.asOf}} را کنترل و تأیید کردم.</label>
   <button type="button" :disabled="!draft.confirmed" @click="prepare">آماده‌سازی پیش‌نمایش برنامه</button>
  </template>
 </section>
</template>
<style scoped>
.input-panel{margin:12px 0;padding:10px;border:1px solid #d6e5e3;border-radius:12px}.input-panel h4{margin-top:24px;color:#176b63}.input-panel label{display:block;flex:1 1 155px}.input-panel input:not([type=checkbox]),.input-panel select,.input-panel textarea{min-height:44px;width:100%;box-sizing:border-box;border:1px solid #adc7c4;padding:8px;border-radius:8px;background:white;font:inherit}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:8px}.line{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.item{margin:8px 0;padding:10px;background:#f6faf9;border-radius:8px;border:1px solid #d6e5e3}.item small{display:block;color:#54696b}.material{padding:5px;border-bottom:1px solid #d6e5e3}.material>span{flex:1 1 200px}.hint{background:#fff3dc;color:#82500c;padding:8px;border-radius:8px}.confirm{padding:12px;background:#e5f4ed;margin:10px 0}
</style>
