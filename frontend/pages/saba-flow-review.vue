<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {useSabaManagerNavigationScope} from '../composables/useSabaManagerNavigationScope.js'
const navScope=useSabaManagerNavigationScope()
import {blankFlow,validateFlowSnapshot,parseGoogleMovementTSV,mergeDraftMovements,parseGoogleDailyTSV,mergeObservations,parseGooglePatternTSV,mergePatterns,draftStockView,tenDaySuggestions,assertRetainedDrafts} from '../shared/saba-flow-review.mjs'
import {stations} from '../shared/saba-cutting.mjs'
definePageMeta({path:'/dashboard/saba-flow-review'})
useHead({title:'گردش پیشنهادی انبار و برنامه ده‌روزه صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const api='/api/admin/saba-flow-review',data=ref(null),pending=ref(null),revision=ref(0),today=ref(''),ready=ref(false),busy=ref(false),message=ref(''),moveText=ref(''),dailyText=ref(''),patternText=ref(''),confirmDaily=ref(false),shop=ref('all')
const active=computed(()=>pending.value||data.value)
const stock=computed(()=>active.value?draftStockView(active.value):[])
const plan=computed(()=>active.value?tenDaySuggestions(active.value):null)
const show=r=>shop.value==='all'||r.workshop===shop.value
const fmt=n=>n==null?'نامشخص':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:6}).format(n)
const station=code=>stations.find(s=>s.code===code)?.name||'—'
const stage=s=>({cut:'برش',sewing:'دوخت',final:'بسته‌بندی تأییدشده'})[s]||s
const draft=r=>r.kind==='rawIssue'?'خروج ماده مصرف‌شده':'تحویل برش به دوخت'
const status=r=>r.status==='pending_review'?'نیاز به تأیید مدیر':'منتظر تأیید دریافت'
async function refresh(){
 busy.value=true;message.value=''
 try{const r=await $fetch(api,{cache:'no-store',retry:0});data.value=r.snapshot;revision.value=r.revision;today.value=r.today;pending.value=null;ready.value=true}
 catch{ready.value=false;data.value=null;pending.value=null;message.value='این بخش خصوصی فقط برای مدیر فعال برنامه‌ریزی صبا در دسترس است.'}finally{busy.value=false}
}
onMounted(refresh)
const basis=()=>{
 const s=active.value||blankFlow(today.value)
 return {...s,asOf:today.value>s.asOf?today.value:s.asOf}
}
function addMovement(){
 if(!ready.value||busy.value)return
 try{const s=basis();pending.value=mergeDraftMovements(s,parseGoogleMovementTSV(moveText.value,s.asOf));moveText.value='';message.value='پیش‌نمایش گردش پیشنهاد شده؛ هنوز هیچ سندی ثبت یا تأیید نشده است.'}catch(e){message.value=e.message}
}
function addDaily(){
 if(!ready.value||busy.value)return
 try{const s=basis();pending.value=mergeObservations(s,parseGoogleDailyTSV(dailyText.value,s.asOf,confirmDaily.value));dailyText.value='';confirmDaily.value=false;message.value='پیش‌نمایش خروجی روزانه؛ موارد تکراری با هم جمع نشده‌اند.'}catch(e){message.value=e.message}
}
function addPatterns(){
 if(!ready.value||busy.value)return
 try{const s=basis();pending.value=mergePatterns(s,parseGooglePatternTSV(patternText.value,s.asOf));patternText.value='';message.value='کنترل الگو به پیش‌نمایش افزوده شد؛ اختلاف نظری به عنوان ضایعات واقعی ثبت نمی‌شود.'}catch(e){message.value=e.message}
}
async function upload(e){
 const file=e.target.files?.[0];e.target.value='';if(!file||!ready.value)return
 try{if(file.size>750000)throw Error('فایل بیش از حد بزرگ است.')
 const s=validateFlowSnapshot(JSON.parse(await file.text()));assertRetainedDrafts(data.value,s);pending.value=s;message.value='فایل معتبر شد. پیش‌نمایش را پیش از ذخیره بررسی کنید.'}catch(err){message.value='فایل پذیرفته نشد: '+(err?.message||'')}
}
async function save(){
 if(!ready.value||!pending.value||busy.value)return
 if(!confirm('فقط گزارش خصوصی و پیش‌نویس‌ها در میز کار ذخیره شوند؟ هیچ ثبت عملیاتی انجام نمی‌شود.'))return
 busy.value=true
 try{const r=await $fetch(api,{method:'POST',body:{snapshot:pending.value,revision:revision.value},retry:0});data.value=r.snapshot;revision.value=r.revision;pending.value=null;message.value='گزارش خصوصی ذخیره شد. هیچ گردش انبار عملیاتی ثبت نشد.'}catch{message.value='ذخیره نشد؛ دسترسی، کدهای فعال، تاریخ مبنا و نسخه گزارش را بررسی کنید.'}finally{busy.value=false}
}
</script>
<template><main class="flow-review" dir="rtl">
<header><SabaManagerNav :scope="navScope"/><h1>گردش پیشنهادی انبار و برنامه ده‌روزه</h1><p>کارگاه‌های ۱ و ۲، مستقل از سپیدار و موجودی فروشگاه. ثبت در این صفحه هیچ سند عملیاتی یا تأیید دریافت ایجاد نمی‌کند.</p></header>
<p role="status">{{message}}</p><button :disabled="busy" @click="refresh">بارگیری گزارش</button>
<template v-if="ready">
<section><h2>ورود گردش پیشنهادی فرم</h2><p>از شیت «پیشنهاد گردش انبار صبا»، تمام ستون‌ها همراه سربرگ را کپی کنید. خروج مواد از برش و رسید پیشنهادی خروجی برش به دوخت جدا هستند.</p><textarea v-model="moveText" rows="5" placeholder="ردیف‌های شیت و سربرگ"></textarea><button :disabled="!moveText.trim()||busy" @click="addMovement">پیش‌نمایش و افزودن گردش</button></section>
<section><h2>ورود خروجی واقعی روزانه</h2><p>شیت «گزارش روزانه کار و مصرف صبا» را با سربرگ کپی کنید. فقط پس از کنترل واقعی و کامل بودن گزارش، تأیید کنید. تعداد گزارش‌شده بسته‌بندی جایگزین تأیید نهایی نمی‌شود. خروجی برش و دوخت تولید نهایی شمرده نمی‌شوند.</p><textarea v-model="dailyText" rows="5" placeholder="گزارش روزانه همراه سربرگ"></textarea><label><input type="checkbox" v-model="confirmDaily"> گزارش روزانه به‌صورت کامل و مستقل با منبع تطبیق داده شده است</label><button :disabled="!confirmDaily||!dailyText.trim()||busy" @click="addDaily">پیش‌نمایش عملکرد روزانه</button><p>موجودی تأییدشده و تعطیلی استثنایی را نیز می‌توان در یک فایل ساختاریافتهٔ خصوصی وارد کرد.</p><input type="file" accept=".json,application/json" @change="upload" :disabled="busy"></section>
<section><h2>کنترل ضریب ثابت الگو</h2><p>از شیت «کنترل ضریب ثابت صبا» همراه سربرگ کپی کنید. اگر ضریب تأییدشده یا مصرف واقعی موجود نیست، نامشخص باقی می‌ماند. اختلاف الگو ضایعات واقعی نیست.</p><textarea v-model="patternText" rows="5" placeholder="کنترل ضریب ثابت صبا و سربرگ"></textarea><button :disabled="!patternText.trim()||busy" @click="addPatterns">پیش‌نمایش کنترل الگو</button></section><div class="controls"><button :disabled="!pending||busy" @click="save">ذخیره گزارش خصوصی</button><button :disabled="!pending||busy" @click="pending=null">لغو پیش‌نمایش</button><label>کارگاه <select v-model="shop"><option value="all">هر دو (جداگانه)</option><option value="1">۱</option><option value="2">۲</option></select></label></div>
<template v-if="active">
<p>مبنای گزارش: {{active.asOf}} · {{pending?'پیش‌نمایش ذخیره‌نشده':'ذخیره‌شده'}} · مقدار نامشخص، صفر نیست.</p>
<section><h2>گردش‌های پیشنهادی</h2><p>{{fmt(active.movements.filter(show).length)}} ردیف · همگی در انتظار بررسی</p><div class="scroll"><table><thead><tr><th>تاریخ / کارگاه</th><th>نوع سند / کد کالا</th><th>مبدا</th><th>مقصد</th><th>مقدار</th><th>وضعیت / مرجع</th></tr></thead><tbody><tr v-for="r in active.movements.filter(show)" :key="r.reportId+r.rowId+r.kind"><td>{{r.date}}<br>کارگاه {{r.workshop}}</td><td>{{draft(r)}}<br>{{r.sku}}</td><td>{{station(r.from)}} ({{r.from}})</td><td>{{r.to?station(r.to)+' ('+r.to+')':'خروج مصرف'}}</td><td>{{fmt(r.quantity)}} {{r.unit}}</td><td>{{status(r)}}<br><small>{{r.reportId}} / {{r.rowId}}</small></td></tr></tbody></table></div></section>
<section><h2>موجودی و گردش معلق</h2><p>موجودی فقط از شمارش یا سند تأییدشدهٔ مستقل می‌آید. گردش پیشنهادی به آن اضافه یا از آن کسر نمی‌شود تا دوباره‌کاری و دوباره‌شماری رخ ندهد.</p><div class="scroll"><table><thead><tr><th>کارگاه / انبار / کالا</th><th>مانده مشاهده‌شده</th><th>تاریخ و مرجع</th><th>خروج پیشنهادی</th><th>رسید پیشنهادی</th></tr></thead><tbody><tr v-for="r in stock.filter(show)" :key="r.workshop+r.station+r.sku+r.unit"><td>کارگاه {{r.workshop}} · {{station(r.station)}}<br>{{r.name||r.sku}} ({{r.sku}})</td><td>{{fmt(r.observed)}} {{r.unit}}</td><td>{{r.stockDate||'—'}}<br><small>{{r.sourceRef||''}}</small></td><td>{{fmt(r.pendingIssue)}} {{r.unit}}</td><td>{{fmt(r.pendingReceipt)}} {{r.unit}}</td></tr></tbody></table></div></section>
<section><h2>کنترل مصرف الگو</h2><p>{{fmt(active.patterns.filter(show).length)}} ردیف · ضریب ثابت از منبع · اختلاف نظری جدا از ضایعات واقعی</p><div class="scroll"><table><thead><tr><th>کارگاه / ایستگاه / کد برش</th><th>ماده / تعداد واقعی</th><th>ضریب ثابت</th><th>مصرف نظری خالص</th><th>مصرف واقعی خالص</th><th>ضایعات واقعی</th><th>اختلاف نظری</th></tr></thead><tbody><tr v-for="r in active.patterns.filter(show)" :key="r.reportId+r.rowId"><td>{{r.date}} · کارگاه {{r.workshop}} · {{station(r.station)}}<br>{{r.productCode}}</td><td>{{r.materialCode||'—'}}<br>{{fmt(r.actual)}} عدد</td><td>{{fmt(r.metersPerUnit)}} متر<br><small>{{r.revision||'مرجع نامشخص'}}</small></td><td>{{fmt(r.expectedNetMeters)}} متر</td><td>{{fmt(r.measuredNetMeters)}} متر</td><td>{{fmt(r.wasteMeters)}} متر</td><td>{{fmt(r.varianceMeters)}} متر</td></tr></tbody></table></div></section><section v-if="plan"><h2>پیشنهاد ده روز تقویمی بعد</h2><p>مبنای نمونه: {{plan.past[0]}} تا {{plan.past.at(-1)}}؛ تقویم بعد: {{plan.next[0]}} تا {{plan.next.at(-1)}}. پنجشنبه و جمعه و تعطیلی ثبت‌شده برنامه‌ریزی نمی‌شوند. با حداقل سه روز مشاهده تأییدشده برای همان کالا، واحد و ایستگاه، کمینهٔ عملکرد روزانه مبناست. هر ردیف مستقل است؛ جمع آن‌ها برنامه قطعی یا رزرو منابع مشترک نیست. سفارش، نیرو، مواد و ظرفیت مراحل بعد باید جداگانه تأیید شوند.</p>
<p>کارگاه ۱: {{fmt(plan.workdays['1'].length)}} روز کاری · کارگاه ۲: {{fmt(plan.workdays['2'].length)}} روز کاری</p>
<p v-if="!plan.rows.filter(show).length">داده واقعی تأییدشده برای پیشنهاد در دسترس نیست.</p>
<div v-else class="scroll"><table><thead><tr><th>کارگاه / مرحله</th><th>کالا</th><th>روزهای مشاهده</th><th>پیشنهاد روزانه</th><th>سقف نمونه ده‌روزه</th></tr></thead><tbody><tr v-for="r in plan.rows.filter(show)" :key="r.workshop+r.station+r.stage+r.sku+r.unit"><td>کارگاه {{r.workshop}} · {{stage(r.stage)}}<br>{{station(r.station)}}</td><td>{{r.name}} ({{r.sku}})</td><td>{{fmt(r.sampleDays)}} · {{r.days.map(d=>d.date).join('، ')}}</td><td>{{fmt(r.conservativeDaily)}} {{r.unit}}</td><td>{{fmt(r.illustrativeQuantity)}} {{r.unit}}<br><small>مشروط به ظرفیت و سفارش واقعی</small></td></tr></tbody></table></div></section>
</template><p v-else>هنوز گزارش خصوصی ذخیره نشده است.</p>
</template><SabaManagerNav :scope="navScope" mode="footer"/></main></template>
<style scoped>
.flow-review{max-width:1200px;margin:auto;padding:1rem;color:#173844}.flow-review section{border:1px solid #cbdcde;border-radius:12px;padding:1rem;margin:.8rem 0;background:#fff}.flow-review textarea{display:block;width:100%;box-sizing:border-box;min-height:95px;resize:vertical;font:inherit;border:1px solid #9fb7bd;border-radius:7px;padding:.6rem}.flow-review button,.flow-review select,.flow-review input[type=file]{font:inherit;padding:.6rem;margin:.4rem;border-radius:6px}.flow-review button{background:#087e83;color:#fff;border:0}.flow-review button:disabled{opacity:.5}.controls{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem}.scroll{overflow:auto}table{border-collapse:collapse;min-width:800px;width:100%}td,th{text-align:right;border-bottom:1px solid #dde7e9;padding:.55rem;vertical-align:top}small{color:#5b7079;overflow-wrap:anywhere}
</style>
