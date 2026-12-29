<script setup>
import {computed,ref,onMounted} from 'vue'
import {tehranToday} from '../shared/saba-survey.mjs'
import {quantity} from '../shared/saba-order-plan.mjs'
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import {setOrderEstimate,standardSetScope,isStandardSetScope} from '../shared/saba-set-capacity-report.mjs'
definePageMeta({layout:'production',path:'/production/set-capacity',alias:['/dashboard/saba-set-capacity-report']})
useHead({title:'ظرفیت تولید مدل‌ها',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),router=useRouter(),month=ref(tehranToday().slice(0,7)),data=ref(null),busy=ref(false),error=ref(''),amount=ref('200'),selectedDay=ref('')
const endpoint='/api/planning/saba-set-capacity-report',catalog=ref([]),catalogBusy=ref(false),workshop=ref('all'),selected=ref(null),productQuery=ref(''),semantic=ref(null),semanticBusy=ref(false)
let semanticEpoch=0
const eligible=computed(()=>catalog.value)
const localOptions=computed(()=>rankProducts(eligible.value,productQuery.value,{retain:g=>g.code===selected.value?.code}))
const productOptions=computed(()=>{const codes=semantic.value?.mode==='rerank'?semantic.value.codes:[];return [...codes.map(code=>localOptions.value.find(g=>g.code===code)).filter(Boolean),...localOptions.value.filter(g=>!codes.includes(g.code))]})
const similarOptions=computed(()=>semantic.value?.mode==='similar'&&!rankProducts(eligible.value,productQuery.value).length?semantic.value.codes.map(code=>eligible.value.find(g=>g.code===code)).filter(Boolean):[])
const reportUnit=computed(()=>data.value?.scope?.unit??selected.value?.unit??'عدد')
function clearSemantic(){semanticEpoch++;semantic.value=null;semanticBusy.value=false}
function changeQuery(q){productQuery.value=q;clearSemantic()}
async function checkSemantic(){const q=productQuery.value.trim(),w=workshop.value;if(!q||semanticBusy.value)return;const epoch=++semanticEpoch;semanticBusy.value=true;semantic.value=null;try{const x=await $fetch('/api/planning/saba-set-capacity-search',{method:'POST',body:{query:q,workshop:w},retry:0,cache:'no-store'});if(epoch===semanticEpoch&&q===productQuery.value.trim()&&w===workshop.value&&Array.isArray(x.codes)&&['lexical','similar','rerank'].includes(x.mode))semantic.value=x}catch{if(epoch===semanticEpoch)semantic.value={mode:'lexical',codes:[]}}finally{if(epoch===semanticEpoch)semanticBusy.value=false}}
function clearProduct(){serial++;selected.value=null;data.value=null;busy.value=false;clearSemantic();error.value=''}
function chooseProduct(g){const exact=eligible.value.find(x=>x.code===g.code&&x.shop===g.shop&&x.unit===g.unit);if(!exact)return;selected.value=exact;productQuery.value='';clearSemantic();void load()}
async function loadCatalog(){catalogBusy.value=true;error.value='';try{const x=await $fetch(endpoint,{query:{catalog:'1'},cache:'no-store',retry:0});if(!Array.isArray(x.products)||!x.products.length)throw Error('catalog');catalog.value=x.products;const code=typeof route.query.code==='string'?route.query.code:null;if(!code)return;const exact=catalog.value.find(g=>g.code===code&&(!route.query.workshop||route.query.workshop==='all'||g.shop===route.query.workshop)&&(!route.query.unit||g.unit===route.query.unit));if(exact)selected.value=exact;else error.value='کالای موردنظر معتبر نیست؛ محصول را انتخاب کنید.';if(selected.value)await load()}catch(e){error.value=[401,403].includes(e.statusCode??e.response?.status)?'دسترسی مدیر تولید لازم است.':'فهرست کالا دریافت نشد؛ دوباره تلاش کنید.'}finally{catalogBusy.value=false}}
const fa=(v,n=1)=>v==null?'نامشخص':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:n}).format(v)
const duration=h=>h==null?'نامشخص':fa(Math.floor(Math.ceil(h*60)/60),0)+' ساعت و '+fa(Math.ceil(h*60)%60,0)+' دقیقه'
const estimate=computed(()=>setOrderEstimate(quantity(amount.value),data.value?.evidence,data.value?.normalMinutes,data.value?.scenario,data.value?.scope??selected.value??standardSetScope))
const example=computed(()=>[200,2000].map(q=>({q,value:setOrderEstimate(q,data.value?.evidence,data.value?.normalMinutes,data.value?.scenario,data.value?.scope??selected.value??standardSetScope)})))
const day=computed(()=>data.value?.goals.daily.find(r=>r.date===selectedDay.value))
const nominalStage=computed(()=>data.value?.scenario?.stages?.find(r=>r.stage==='elastic')??(isStandardSetScope(data.value?.scope)&&!data.value?.scenario?{seconds:25,resources:1}:null))
const cards=computed(()=>{const e=data.value?.evidence,m=data.value?.normalMinutes,n=setOrderEstimate(1,e,m,data.value?.scenario,data.value?.scope??selected.value??standardSetScope)?.nominal;return [{name:'ظرفیت اسمی خط',value:n?.nominalPerHour,day:m!=null&&n?.nominalPerHour!=null?n.nominalPerHour*m/60:null,info:data.value?.scenario?'سناریوی ثبت‌شده مدیر؛ بدون توقف':isStandardSetScope(data.value?.scope)?'نمونه یک ایستگاه مستقل در هر مرحله؛ برش آماده':'زمان‌سنجی این کالا ثبت نشده است'},{name:'ظرفیت مؤثر',value:n?.adjustedPerHour,day:m!=null&&n?.adjustedPerHour!=null?n.adjustedPerHour*m/60:null,info:'با کسر توقف و راندمان اندازه‌گیری‌شده یا سناریوی مدیر'},{name:'ظرفیت واقعی ثبت‌شده',value:e?.mean!=null&&m?e.mean*60/m:null,day:e?.mean,info:'میانگین روزهای کاری دارای رسید نهایی'},{name:'ظرفیت محافظه‌کارانه',value:e?.lower!=null&&m?e.lower*60/m:null,day:e?.lower,info:'میانگین نیمه پایین سوابق، نه کمترین روز'},{name:'ظرفیت آزاد برای سفارش',value:null,day:null,info:'پس از بررسی تعهدها، موجودی و منابع؛ نیازمند تأیید برنامه'}]})
const monthlyWorkdays=computed(()=>data.value?.goals?.periods?.at(-1)?.workdays??null)
const monthCapacity=day=>Number.isFinite(day)&&monthlyWorkdays.value!=null?Math.floor(day*monthlyWorkdays.value):null
const peak=computed(()=>Math.max(1,...cards.value.map(x=>x.day??0)))
let serial=0
async function load(background=false){if(!selected.value)return;const g=selected.value,m=month.value,n=++serial;busy.value=true;error.value='';if(background!==true)data.value=null
 try{const x=await $fetch(endpoint,{query:{month:m,workshop:g.shop,code:g.code,unit:g.unit},cache:'no-store',retry:0});if(n===serial){if(x.scope?.code!==g.code||x.scope?.shop!==g.shop||x.scope?.unit!==g.unit||x.month!==m)throw Error('scope');data.value=x;if(!x.goals.daily.some(r=>r.date===selectedDay.value))selectedDay.value=x.goals.daily.find(r=>r.date===x.today)?.date??x.goals.daily[0]?.date??'';if(background!==true)await router.replace({query:{...route.query,month:m,workshop:g.shop,code:g.code,unit:g.unit}})}}
 catch(e){if(n===serial)error.value=[401,403].includes(e.statusCode??e.response?.status)?'دسترسی مدیر تولید لازم است.':'دریافت اطلاعات ناموفق بود؛ دوباره تلاش کنید.'}
 finally{if(n===serial)busy.value=false}}
onMounted(loadCatalog)
function printReport(){window.print()}
function categoryLabel(v){return ({urgent:'فوری',custom:'اختصاصی',website:'سایت'})[v]??'فوری'}
useVisibleLiveRefresh(async()=>{if(selected.value)await load(true);else if(!catalog.value.length)await loadCatalog();return !error.value},{enabled:()=>!busy.value&&!catalogBusy.value&&!semanticBusy.value&&!productQuery.value,interval:120000,scopes:['production-reports','production-plan']})
</script>
<template>
<main class="presentation" dir="rtl">
<header><div><p class="eyebrow">کارخانه‌یار صبا<span v-if="selected"> · کارگاه {{fa(Number(selected.shop),0)}}</span></p><h1>ظرفیت تولید مدل‌ها</h1><h2 v-if="selected">{{selected.name}}</h2><p v-if="selected">مدل {{selected.code}} · واحد: {{reportUnit==='ست'?'یک ست کامل':reportUnit}}</p></div><div class="controls"><div class="picker"><SabaSearchCombobox id="capacity-product" :query="productQuery" :selected-name="selected?.name||''" :selected-code="selected?.code||''" :options="productOptions" :limit="200" label="انتخاب محصول" placeholder="نام، کد یا مدل کالا" :disabled="catalogBusy" @query="changeQuery" @select="chooseProduct" @clear="clearProduct"/><button v-if="productQuery.trim().includes(' ')" type="button" :disabled="semanticBusy" @click="checkSemantic">{{semanticBusy?'در حال بررسی…':'بررسی نتایج مشابه'}}</button><p v-if="semantic?.mode==='lexical'">جستجوی معمول نمایش داده می‌شود.</p><div v-if="similarOptions.length"><p>کالاهای پیشنهادی (نیازمند انتخاب):</p><button v-for="g in similarOptions" :key="g.code" type="button" @click="chooseProduct(g)">{{g.name}}</button></div></div><button :disabled="!data" @click="printReport">چاپ گزارش ظرفیت / PDF</button></div></header>
<p v-if="!selected&&!catalogBusy&&!error">محصول موردنظر را انتخاب کنید تا ظرفیت آن نمایش داده شود.</p><p v-if="busy||catalogBusy" role="status">در حال دریافت داده‌های تولید…</p><p v-if="error" role="alert">{{error}}</p>
<template v-if="data">
<section class="evidence"><strong>مبنای محاسبه</strong><span>بازه {{data.evidence.from}} تا {{data.evidence.to}} · نسخه سپیدار {{data.evidence.sourceAsOf??'نامشخص'}} · آخرین رسید {{data.evidence.lastReceipt??'ندارد'}}</span><span>{{fa(data.evidence.days,0)}} روز کاری دارای تولید ثبت‌شده، {{data.evidence.days?fa(data.evidence.quantity,0):'بدون رسید ثبت‌شده'}} {{reportUnit}}؛ {{fa(data.evidence.excluded,0)}} روز تعطیل از برآورد کنار گذاشته شد.</span><span>مدت معمول روز: {{fa(data.normalMinutes==null?null:data.normalMinutes/60)}} ساعت (گزارش مدیر؛ زمان‌های واقعی روزانه ثبت نشده‌اند).</span></section>
<h2>ظرفیت تولید مدل انتخاب‌شده</h2><p class="notice" v-if="monthlyWorkdays!=null">بازه ماه جاری: {{fa(monthlyWorkdays,0)}} روز کاری. ظرفیت ماهانه برآورد اختصاص کامل خط به همین مدل است، نه تعهد تولید.</p>
<div class="cards"><article v-for="c in cards" :key="c.name"><h3>{{c.name}}</h3><div class="number">{{fa(c.value)}} <small>{{reportUnit}} / ساعت</small></div><div>{{fa(c.day)}} {{reportUnit}} / روز</div><div class="monthly-capacity">ماهانه: <b>{{fa(monthCapacity(c.day),0)}}</b> {{reportUnit}}</div><div class="bar" aria-hidden="true"><i :style="{width:(c.day==null?0:c.day/peak*100)+'%'}"/></div><p>{{c.info}}</p></article></div>
<p v-if="nominalStage" class="notice">ظرفیت اسمی عملیات کش‌دوزی با {{fa(nominalStage.seconds)}} ثانیه و {{fa(nominalStage.resources)}} ایستگاه، {{fa(nominalStage.resources*3600/nominalStage.seconds)}} عملیات در ساعت است؛ ظرفیت کل خط نیست. <span v-if="isStandardSetScope(data.scope)&&!data.scenario">نمونه اسمی با برش آماده و یک ایستگاه در هر مرحله ۲۵، ۳۰ و ۴۵ ثانیه است.</span> ظرفیت واقعی به نفرات، توقف‌ها، کارهای دیگر و موجودی بستگی دارد.</p><p v-else-if="!data.scenario" class="notice">زمان اسمی این کالا ثبت نشده است.</p>
<section class="statistics"><h2>سابقه تولید واقعی</h2><div class="stats"><span>کمترین روز <b>{{fa(data.evidence.minimum,0)}}</b></span><span>میانه <b>{{fa(data.evidence.median,0)}}</b></span><span>بیشترین روز <b>{{fa(data.evidence.maximum,0)}}</b></span><span>میانگین نیمه بالا <b>{{fa(data.evidence.upper)}}</b></span></div><div class="chart" role="list" aria-label="تولید واقعی روزانه"><div v-for="r in data.evidence.rows" :key="r.date" role="listitem"><span>{{r.date.slice(5)}}</span><i :style="{width:(r.quantity/(data.evidence.maximum||1)*100)+'%'}"/><b>{{fa(r.quantity,0)}}</b></div></div></section>
<section class="estimate"><h2>برآورد زمان تولید سفارش</h2><label>تعداد {{reportUnit}}<input v-model="amount" inputmode="numeric"/></label><div v-if="estimate" class="estimate-grid"><article><small>برآورد محافظه‌کارانه</small><strong>{{duration(estimate.lower?.hours)}}</strong><span>{{fa(estimate.lower?.days,2)}} روز کاری معادل · {{fa(estimate.lower?.wholeDays,0)}} روز کاری کامل</span></article><article><small>برآورد با میانگین واقعی</small><strong>{{duration(estimate.mean?.hours)}}</strong></article><article><small>اسمی ایده‌آل</small><strong>{{duration(estimate.nominal?.idealHours)}}</strong></article></div><p v-else>تعداد صحیح و مثبت وارد کنید.</p><div class="examples"><span v-for="r in example" :key="r.q">{{fa(r.q,0)}} {{reportUnit}}: {{duration(r.value?.lower?.hours)}} محافظه‌کارانه</span></div><p>این زمان تولید است، نه موعد تحویل. ظرفیت آزاد، مواد، برش، سفارش‌ها و توقف‌ها هنوز تأیید نشده‌اند.</p></section>
<section><h2>هدف ماه، دهه‌ها و عملکرد</h2><p>مدیر هدف پایه را تعیین می‌کند؛ مازاد ویژه پس از تأیید پوشش اضافه می‌شود. سقف محافظه‌کارانه فقط پیشنهاد ظرفیت همین مدل است، نه هدف ذخیره‌شده.</p><p>هدف پیشنهادی با لحاظ سفارش‌های موجود: <b>{{fa(data.goals.monthlyProposed,0)}} {{reportUnit}}</b> · سفارش قطعی ماه {{fa(data.goals.confirmed,0)}} · درخواست سایت {{fa(data.goals.storefront,0)}}.</p><div class="periods"><article v-for="r in data.goals.periods" :key="r.label"><h3>{{r.label}} · {{fa(r.workdays,0)}} روز کاری</h3><dl><dt>هدف پایه</dt><dd>{{fa(r.base,0)}}</dd><dt>هدف ویژه ناخالص</dt><dd>{{fa(r.specialGross,0)}}</dd><dt>مازاد خالص ویژه</dt><dd>{{fa(r.specialNet,0)}}</dd><dt>پوشش نامشخص</dt><dd>{{fa(r.specialUnknown,0)}}</dd><dt>پایه + مازاد</dt><dd>{{fa(r.basePlusNet,0)}}</dd><dt>سقف محافظه‌کارانه اختصاصی</dt><dd>{{fa(r.dedicatedLowerCapacity,0)}}</dd><dt>تولید واقعی سپیدار</dt><dd>{{r.actual==null?'بدون رسید ثبت‌شده':fa(r.actual,0)}}</dd></dl></article></div>
<label>روز کاری انتخابی<select v-model="selectedDay"><option v-for="r in data.goals.daily" :key="r.date" :value="r.date">{{r.date}}</option></select></label><div v-if="day" class="daily"><strong>هدف پایه پیشنهادی روز: {{fa(day.base,0)}}</strong><span>واقعی: {{day.actual==null?'بدون رسید ثبت‌شده':fa(day.actual,0)}}</span><p v-if="!day.special.length">هدف ویژه‌ای ثبت نشده است.</p><p v-for="(r,i) in day.special" :key="i">{{categoryLabel(r.category)}}: {{fa(r.quantity,0)}} · پوشش {{fa(r.covered,0)}}</p></div></section>
<footer><NuxtLink :to="{path:'/production/targets',query:{workshop:data.scope.shop,month}}">تعیین هدف ماهانه و ویژه</NuxtLink><NuxtLink :to="{path:'/production/hourly-capacity',query:{workshop:data.scope.shop,month,code:data.scope.code,unit:data.scope.unit,stage:'finished'}}">تنظیم ظرفیت ساعتی</NuxtLink><NuxtLink :to="{path:'/production',query:{workshop:data.scope.shop}}">تقویم تولید</NuxtLink></footer>
</template>
</main>
</template>
<style scoped>
.presentation{max-width:1180px;margin:auto;padding:20px;box-sizing:border-box;color:#163f46;background:#f8fbfb}.presentation h1{font-size:clamp(23px,3.8vw,36px);line-height:1.55;margin:5px 0}.presentation h2{font-size:22px;margin-top:24px}.eyebrow{font-weight:bold;color:#287369}.presentation header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.controls,.examples,footer,.stats{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.controls .picker{width:min(100%,360px);min-width:220px}.presentation label{display:grid;gap:6px;max-width:250px;margin:10px 0}.presentation input,.presentation select,.presentation button{padding:10px;border:1px solid #b9d1cf;border-radius:8px;max-width:100%;font:inherit;background:white}.presentation button{background:#176d66;color:white;cursor:pointer}.evidence{display:grid;gap:5px;border-right:4px solid #257e74;background:#e6f4f1;padding:13px;border-radius:10px}.cards,.periods,.estimate-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px}.cards article,.periods article,.estimate-grid article,.statistics,.estimate,.daily{padding:14px;background:white;border:1px solid #d5e6e3;border-radius:12px;min-width:0}.cards h3,.periods h3{margin:0 0 10px;font-size:16px}.number{font-size:clamp(25px,3.5vw,36px);font-weight:bold;color:#12695e}.number small{font-size:12px}.bar{height:8px;background:#edf3f3;border-radius:8px;margin:10px 0;overflow:hidden}.bar i,.chart i{height:100%;display:block;background:#2c9b89;border-radius:8px}.cards p,.notice{font-size:13px;line-height:1.7}.notice{padding:10px;background:#fff2d6;border-radius:10px}.stats span{display:grid;min-width:100px;background:#f6faf9;padding:10px;border-radius:8px}.chart{display:grid;gap:3px;margin-top:14px}.chart div{display:grid;grid-template-columns:50px 1fr 60px;align-items:center;gap:8px;font-size:12px}.chart i{height:9px}.estimate-grid article{display:grid;gap:8px}.estimate-grid strong{font-size:25px;color:#116e64}.examples{margin-top:12px}.examples span{background:#edf5f4;padding:8px;border-radius:6px}.periods dl{display:grid;grid-template-columns:1fr auto;gap:6px;font-size:13px}.periods dd{margin:0;font-weight:bold}.daily{display:grid;gap:6px}footer{margin-top:16px}footer a{color:#17665c} @media print{.controls,footer{display:none!important}.presentation{background:white;padding:0}.cards,.periods,.estimate-grid{display:grid;grid-template-columns:repeat(3,1fr)}article,section{break-inside:avoid}.chart{display:none}.presentation h2{margin-top:10px}.presentation h1{font-size:26px}}

.presentation,.presentation *{box-sizing:border-box}
.presentation{width:100%;min-width:0;overflow-wrap:anywhere}
.presentation header>div{min-width:0}
.controls{min-width:0;max-width:100%}
.controls .picker{min-width:0;width:min(100%,360px)}
.presentation button,.presentation input,.presentation select{min-height:44px}
.presentation .number,.estimate-grid strong,.periods dd{overflow-wrap:anywhere}
.chart div{grid-template-columns:42px minmax(0,1fr) minmax(48px,auto)}
.presentation button:disabled{opacity:.55;cursor:not-allowed}
.presentation footer a{display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;border:1px solid #d5e6e3;border-radius:9px;text-decoration:none;background:#fff}
@media(max-width:720px){
 .presentation{padding:12px}
 .presentation header{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
 .presentation header h1{font-size:clamp(20px,5.5vw,27px);line-height:1.55}
 .presentation header h2{font-size:17px;margin:6px 0}
 .controls{display:grid;width:100%;grid-template-columns:minmax(0,1fr);gap:8px}
 .controls .picker{width:100%;max-width:none}
 .controls>button,.picker>button{width:100%;min-height:46px}
 .presentation label{max-width:none;width:100%}
 .presentation input,.presentation select{width:100%;font-size:16px}
 .cards,.periods,.estimate-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .cards article,.periods article,.estimate-grid article,.statistics,.estimate,.daily{padding:10px}
 .cards h3,.periods h3{font-size:13px;line-height:1.65}
 .number,.estimate-grid strong{font-size:22px}
 .stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
 .stats span{min-width:0;overflow-wrap:anywhere}
 .presentation h2{font-size:18px;margin-top:18px}
 .periods dl{grid-template-columns:minmax(0,1fr) minmax(0,auto);font-size:11px}
 .presentation footer{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
 .presentation footer a{justify-content:center;text-align:center}
}
@media(max-width:380px){.cards,.periods,.estimate-grid{grid-template-columns:minmax(0,1fr)}.presentation{padding:9px}}
@media print{:global(.production-navigation),:global(.production-download){display:none!important}.presentation{max-width:none;width:100%}.presentation header{display:block}.presentation h1{font-size:21px}.presentation h2{font-size:16px}}
.monthly-capacity{background:#e8f4ef;border-radius:8px;padding:7px;margin-top:8px;font-size:13px;color:#17665b}.monthly-capacity b{font-size:16px}
</style>
