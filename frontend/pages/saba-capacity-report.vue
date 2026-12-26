<script setup>
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import {solar} from '../shared/saba-survey.mjs'
function solarLabel(month,day){
 const date=solar(month+'-'+day)
 return date?date.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n]):'تاریخ شمسی نامعتبر'
}
import {periodPlan, monthDays} from '../shared/saba-period.mjs'
const period=ref({month:'',start:1,weekly:false,slots:[],jobs:[],confirmed:false})
const lastDay=computed(()=>period.value.weekly?period.value.start+6:monthDays(period.value.month))
const schedule=computed(()=>periodPlan({...period.value,end:lastDay.value}))
const allocation=()=>({day:period.value.start,shift:1,person:'',machine:'',time:null})
function attachReport(){
 const plan=period.value, data=normalizeCapacity(row.value)
 if(!data?.confirmed||!data.unit||data.month!==plan.month||changed.value||!rev.value){
  message.value='ابتدا گزارش تأییدشدهٔ همین ماه را با واحد مشخص ذخیره یا باز کنید.'
  return
 }
 const index=plan.jobs.findIndex(j=>j.row.workshop===data.workshop&&j.row.product===data.product)
 const job={row:data,target:null,demand:null,mix:data.steps.map(()=>[allocation()])}
 if(index<0)plan.jobs.push(job)
 else if(confirm('گزارش جایگزین و تخصیص این کالا پاک شود؟'))plan.jobs.splice(index,1,job)
 plan.confirmed=false
}
function startPeriod(){
 if(!monthOK(base().month)){message.value='ماه شمسی را بررسی کنید.';return}
 if(period.value.month&&!confirm('برنامهٔ جاری پاک شود؟'))return
 period.value={month:base().month,start:1,weekly:false,slots:[],jobs:[],confirmed:false}
}
const showPlan=n=>n==null?'نیازمند داده':num(n)
function printPlan(){window.print()}
import {stages, monthOK, capacityReport, normalizeCapacity, completeSetCount} from '../shared/saba-capacity.mjs'
definePageMeta({layout:'production',path:'/production/capacity-report',alias:['/dashboard/saba-capacity-report']})
useHead({title:'ثبت عملکرد و ظرفیت تولید صبا', meta:[{name:'robots',content:'noindex, nofollow'}]})
const path='/api/admin/saba-capacity'
const dateParts=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit'}).formatToParts(new Date())
const month=ref(dateParts.find(p=>p.type==='year').value+'-'+dateParts.find(p=>p.type==='month').value)
const workshop=ref('1'), product=ref(''), products=ref([]), row=ref(null), rev=ref(0), allowed=ref(false)
const reportProductOptions=computed(()=>rankProducts(products.value.map(name=>({code:name,name})),product.value))
const message=ref(''), busy=ref(false), changed=ref(false), selected=ref('')
const num=n=>n==null?'نیازمند داده':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:1}).format(n)
const latin=x=>String(x).replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15))
const base=()=>({workshop:workshop.value,month:latin(month.value).replace('/','-'),product:product.value.trim(),confirmed:false,unit:null,steps:[]})
const report=computed(()=>row.value?capacityReport(row.value):null)
const unitName=computed(()=>row.value?.unit==='set'?'ست سالم':'عدد سالم')
const estimator=ref(null)
const calculated=computed(()=>completeSetCount(estimator.value?.parts))
const options=computed(()=>stages.filter(s=>!row.value?.steps.some(x=>x.name===s)))
function say(e,fallback){message.value=e?.data?.message || fallback}
async function run(fn){
 if(busy.value)return
 busy.value=true;message.value=''
 try{await fn()}catch(e){if(e?.status===403 || e?.statusCode===403) allowed.value=false;say(e,'ارتباط برقرار نشد. دوباره تلاش کنید.')}
 finally{busy.value=false}
}
async function refresh(){
 const q=base()
 if(!monthOK(q.month)){message.value='ماه را مثل ۱۴۰۵-۰۹ وارد کنید.';return}
 const res=await $fetch(path,{query:{workshop:q.workshop,month:q.month}})
 products.value=res.products;allowed.value=true
}
onMounted(()=>run(refresh))
const loadList=()=>run(refresh)
const open=()=>run(async()=>{
 if(changed.value&&!confirm('تغییرات ذخیره نشده‌اند. گزارش دیگری باز شود؟'))return
 let q=base()
 q.product=q.product.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ')
 if(!monthOK(q.month)||!q.product){message.value='ماه و نام کالا را تکمیل کنید.';return}
 const r=await $fetch(path,{query:{workshop:q.workshop,month:q.month,product:q.product}})
 rev.value=r.revision;row.value=r.row??q;changed.value=false;selected.value='';estimator.value=null
 message.value=rev.value?'گزارش ذخیره‌شده باز شد.':'گزارش جدید باز شد.'
})
const save=()=>run(async()=>{
 if(!row.value.unit){message.value='اول مشخص کنید محصول تکی است یا ست.';return}
 const r=normalizeCapacity(row.value)
 if(r?.steps.some(s=>s.logs.some(l=>!solar(r.month+'-'+l.day)))){message.value='تاریخ شمسی ردیف‌ها را بررسی کنید.';return}
 if(!r){message.value='تعداد سالم و ضایعات را در واحد انتخاب‌شده برای همهٔ شیفت‌ها وارد کنید. روز و شیفت تکراری در یک مرحله مجاز نیست.';return}
 const res=await $fetch(path,{method:'POST',body:{row:r,revision:rev.value}})
 row.value=res.row;rev.value=res.revision;changed.value=false
 message.value='گزارش ذخیره شد.'
})
function add(){if(!options.value.includes(selected.value))return;row.value.steps.push({name:selected.value,plan:null,logs:[]});selected.value='';row.value.confirmed=false;changed.value=true}
function move(i,d){const a=row.value.steps;if(i+d<0||i+d>=a.length)return;[a[i],a[i+d]]=[a[i+d],a[i]];row.value.confirmed=false;changed.value=true}
function removeStage(i){if(row.value.steps[i].logs.length&&!confirm('مرحله و ردیف‌های آن از نسخهٔ در حال ویرایش حذف شوند؟'))return;row.value.steps.splice(i,1);row.value.confirmed=false;changed.value=true}
function setUnit(e){row.value.unit=e.target.value||null;row.value.confirmed=false;estimator.value=null;changed.value=true}
function addLog(s){if(s.logs.length>=62)return;s.logs.push({day:null,shift:1,minutes:null,stop:null,good:null,waste:null,goodSets:null,wasteSets:null});changed.value=true}
function setNumber(obj,key,e){const value=e.target.value;obj[key]=value===''?null:Number(value);changed.value=true}
function estimate(s,k){estimator.value={step:s.name,log:s.logs[k],parts:[{perSet:1,good:null},{perSet:1,good:null}]}}
function applyEstimate(){if(calculated.value===null)return;estimator.value.log.goodSets=calculated.value;changed.value=true;estimator.value=null}
</script>
<template>
 <main dir="rtl" class="cap">
  <header><NuxtLink to="/production/management">بازگشت به مدیریت تولید</NuxtLink><h1>ظرفیت تولید صبا</h1><p>ثبت عملکرد آخر شیفت و برآورد ظرفیت ماهانهٔ هر کالا</p></header>
  <p v-if="message" role="status" class="notice">{{message}}</p>
  <p v-if="!allowed && !busy" class="panel">برای باز کردن گزارش با حساب مدیر وارد شوید. <NuxtLink to="/dashboard">رفتن به مدیریت</NuxtLink></p>
  <template v-if="allowed">
   <section class="panel"><a href="/production/capacity-survey"><b>پرسشنامهٔ روزانهٔ کارگاه ۱ و ۲ صبا ←</b></a><p>ثبت روزانه، شیفت و قطعی برق · برآورد و پیشنهاد تولید · فایل محلی رمزدار</p></section>
   <form class="panel controls" @submit.prevent="open">
    <label>کارگاه<select v-model="workshop" @change="loadList"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label>
    <label>ماه شمسی<input v-model.trim="month" placeholder="۱۴۰۵-۰۹" @change="loadList" required /></label>
    <SabaSearchCombobox id="saba-capacity-products" :query="product" :options="reportProductOptions" label="نام یا کد کالا" placeholder="جستجو یا نام گزارش جدید" allow-custom required :maxlength="100" :disabled="busy" @query="product=$event" @select="g=>product=g.code" @clear="product=''"/>
    <button :disabled="busy" type="submit">باز کردن / ساخت گزارش</button>
    
   </form>
   <details class="panel planning">
    <summary>برنامهٔ هفتگی و ماهانهٔ دو کارگاه</summary>
    <p>ماه را بالا انتخاب کنید. گزارش ذخیره‌شدهٔ هر کالا را باز و به برنامه اضافه کنید. نسخهٔ گزارش در این صفحه ثابت می‌ماند. برای به‌روزرسانی دوباره اضافه کنید. برنامه با بستن صفحه پاک می‌شود.</p>
    <button @click="startPeriod">{{ period.month?'شروع مجدد':'شروع برنامه' }}</button>
    <template v-if="period.month">
     <div @input="period.confirmed=false" @click="e=>{if(e.target.closest('button'))period.confirmed=false}">
      <h3>{{period.month}} · روز {{period.start}} تا {{lastDay}}</h3>
      <label><input type="checkbox" v-model="period.weekly" @change="period.start=1"> هفتهٔ هفت‌روزه در همین ماه</label>
      <label v-if="period.weekly">روز شروع<input type="number" v-model="period.start" min="1" :max="monthDays(period.month)-6"></label>
      <h3>تقویم منابع مشترک</h3>
      <p>برای هر نفر و ماشین یک کد یکتا در هر دو کارگاه استفاده کنید. فقط شیفت‌های کاری را وارد کنید. تعطیلی یعنی بدون شیفت. زمان‌ها به دقیقه‌اند. برای نبود غیبت یا توقف صفر بنویسید.</p>
      <div class="line" v-for="(s,i) in period.slots" :key="i">
       <label>روز<input type="number" v-model="s.day"><small>{{solarLabel(period.month,s.day)}}</small></label>
       <label>شیفت<select v-model="s.shift"><option v-for="n in 2" :value="n">{{n}}</option></select></label>
       <label>نوع<select v-model="s.type"><option value="person">نفر</option><option value="machine">ماشین</option></select></label>
       <label>کد منبع<input v-model.trim="s.id"></label>
       <label>دقیقه شیفت<input type="number" v-model="s.minutes"></label>
       <label>غیبت یا توقف<input type="number" v-model="s.loss"></label>
       <span>مانده {{showPlan(schedule.remaining?.[i]?.left)}}</span>
       <button @click="period.slots.splice(i,1)">حذف شیفت</button>
      </div>
      <button @click="period.slots.push({day:period.start,shift:1,type:'person',id:'',minutes:null,loss:null})">افزودن شیفت منبع</button>
      <button v-if="row" @click="attachReport">افزودن گزارش {{row.product}} · {{row.workshop}}</button>
      <p>نرخ و ضایعات مبنا از شیفت‌های ثبت‌شدهٔ کل ماه است. هر تخصیص برای یک نفر و یک ماشین همزمان است. برای کار بدون ماشین «دستی» بنویسید. هدف و تقاضای واقعی صبا را فقط برای این بازه و سهم این کارگاه وارد کنید.</p>
      <article v-for="(j,i) in period.jobs" :key="i">
       <h3>{{j.row.product}} · کارگاه {{j.row.workshop}} · {{j.row.unit==='set'?'ست':'عدد'}}</h3>
       <button @click="period.jobs.splice(i,1)">حذف از برنامه</button>
       <div class="line"><label>هدف برنامه<input type="number" v-model="j.target"></label><label>تقاضای واقعی صبا<input type="number" v-model="j.demand"></label></div>
       <section v-for="(step,k) in j.row.steps" :key="k">
        <strong>{{step.name}}</strong>
        <div class="line" v-for="(a,h) in j.mix[k]" :key="h">
         <label>روز<input type="number" v-model="a.day"><small>{{solarLabel(period.month,a.day)}}</small></label>
         <label>شیفت<select v-model="a.shift"><option v-for="n in 2" :value="n">{{n}}</option></select></label>
         <label>کد نفر<input v-model.trim="a.person"></label>
         <label>کد ماشین یا دستی<input v-model.trim="a.machine"></label>
         <label>دقیقه مفید<input type="number" v-model="a.time"></label>
         <button @click="j.mix[k].splice(h,1)">حذف تخصیص</button>
        </div>
        <button @click="j.mix[k].push(allocation())">افزودن تخصیص</button>
       </section>
      </article>
     </div>
     <label><input type="checkbox" v-model="period.confirmed"> تقویم، تعطیلی‌ها و تمام تخصیص‌های هر دو کارگاه کامل است.</label>
     <p role="status" v-if="schedule.reason">نیازمند داده · {{schedule.reason}}</p>
     <article v-for="(r,i) in schedule.results" :key="i">
      <h3>{{period.jobs[i].row.product}} · کارگاه {{period.jobs[i].row.workshop}} · {{period.jobs[i].row.unit==='set'?'ست':'عدد'}}</h3>
      <b>سقف سالم {{showPlan(r.ceiling)}} · گلوگاه {{r.bottleneck??'نیازمند داده'}}</b>
      <p>پوشش تقاضا {{showPlan(r.covered)}} · سالم ثبت‌شده {{showPlan(r.actual)}} · عملکرد منهای هدف {{showPlan(r.variance)}}</p>
      <div v-for="s in r.stages" :key="s.name">
       {{s.name}} · تخصیص {{num(s.allocated)}} دقیقه · سقف نهایی مرحله {{showPlan(s.finalLimit)}}
       <p v-if="!s.shifts.length">عملکرد بازه نیازمند داده</p>
       <p v-for="l in s.shifts">{{solarLabel(period.month,l.day)}} شیفت {{l.shift}} · زمان {{l.minutes}} · توقف {{l.stop}} · سالم {{period.jobs[i].row.unit==='set'?l.goodSets:l.good}} · ضایعات {{period.jobs[i].row.unit==='set'?l.wasteSets:l.waste}}</p>
      </div>
     </article>
     <button v-if="schedule.results.length" @click="printPlan">چاپ یا ذخیرهٔ PDF</button>
    </template>
   </details>
   <template v-if="row">
    <section class="panel" @change="changed=true">
     <h2>{{row.product}} · کارگاه {{num(+row.workshop)}} · {{row.month}}</h2>
     <p>مراحل واقعی این کالا را به ترتیب اضافه کنید. آخر هر شیفت فقط جمع خروجی سالم، ضایعات و زمان کار را بزنید؛ زمان‌گیری تک‌تک قطعات لازم نیست.</p>
     <label class="plan">واحد محصول نهایی
      <select :value="row.unit||''" :disabled="busy" @change="setUnit"><option value="">انتخاب واحد</option><option value="single">عدد (کالای تکی)</option><option value="set">ست (چند جزء)</option></select>
     </label>
     <small v-if="!row.unit">برای گزارش‌های قبلی هم ابتدا واحد را انتخاب و شمارش شیفت‌ها را بررسی کنید.</small>
     <small v-else-if="row.unit==='set'">شمارش هر مرحله به تعداد ست قابل تکمیل است، نه جمع قطعات. اگر آن مرحله فقط یک جزء می‌سازد، تعداد لازم از همان جزء برای هر ست را وارد کنید. قطعات باید مربوط به همین مرحله، شیفت و مدل باشند.</small>
     <div class="actions"><select v-model="selected" aria-label="مرحلهٔ خط تولید"><option value="">انتخاب مرحله</option><option v-for="s in options" :key="s">{{s}}</option></select><button type="button" :disabled="!selected||busy" @click="add">افزودن مرحله</button></div>
     <fieldset v-for="(s,i) in row.steps" :key="s.name" :disabled="busy">
      <legend>{{num(i+1)}}. {{s.name}}</legend>
      <div class="actions"><button type="button" class="muted" :disabled="i===0" @click="move(i,-1)">مرحله بالاتر</button><button type="button" class="muted" :disabled="i===row.steps.length-1" @click="move(i,1)">مرحله پایین‌تر</button><button type="button" class="muted" @click="removeStage(i)">برداشتن مرحله</button></div>
      <label class="plan">دقایق مفید نفراتِ اختصاص‌یافته در ماه<input type="number" min="0" step="1" :value="s.plan" @input="setNumber(s,'plan',$event)" /></label>
      <small>بعد از کسر تعطیلی، غیبت، توقف معمول و وقتی که برای کالاهای دیگر کنار گذاشته‌اید. زمان یک نفر یا دستگاه مشترک را دوبار منظور نکنید.</small>
      <div v-for="(l,k) in s.logs" :key="k" class="log">
       <label>روز ماه<input type="text" inputmode="numeric" maxlength="2" :value="l.day" @input="setNumber(l,'day',{target:{value:latin($event.target.value)}})" /><small v-if="l.day!=null">{{solarLabel(row.month,l.day)}}</small></label>
       <label>شیفت<select v-model.number="l.shift"><option :value="1">۱</option><option :value="2">۲</option></select></label>
       <label>نفر-دقیقه اختصاص‌یافته<input type="number" min="1" :value="l.minutes" @input="setNumber(l,'minutes',$event)" /></label>
       <label>نفر-دقیقه توقف<input type="number" min="0" :value="l.stop" @input="setNumber(l,'stop',$event)" /></label>
       <template v-if="row.unit==='set'">
        <label>ست سالم قابل تکمیل<input type="number" min="0" :value="l.goodSets" @input="setNumber(l,'goodSets',$event)" /></label>
        <label>ضایعات (به واحد ست)<input type="number" min="0" :value="l.wasteSets" @input="setNumber(l,'wasteSets',$event)" /></label>
        <button class="muted" type="button" @click="estimate(s,k)">محاسبه از اجزا</button>
       </template>
       <template v-else>
        <label>تعداد سالم<input type="number" min="0" :value="l.good" @input="setNumber(l,'good',$event)" /></label>
        <label>ضایعات (عدد)<input type="number" min="0" :value="l.waste" @input="setNumber(l,'waste',$event)" /></label>
       </template>
       <button class="muted" type="button" @click="estimator=null;s.logs.splice(k,1);changed=true">برداشتن ردیف</button>
       <div v-if="estimator?.log===l" class="result" style="flex:1 1 100%">
        <strong>محاسبهٔ ست قابل تکمیل در همین شیفت</strong>
        <div v-for="(part,j) in estimator.parts" :key="j" class="actions">
         <span>جزء {{num(j+1)}}</span>
         <label>لازم در هر ست<input v-model.number="part.perSet" type="number" min="1" max="1000" /></label>
         <label>تعداد سالم این جزء<input v-model.number="part.good" type="number" min="0" max="1000000" /></label>
         <button class="muted" type="button" :disabled="estimator.parts.length===1" @click="estimator.parts.splice(j,1)">حذف جزء</button>
        </div>
        <div class="actions">
         <button type="button" class="muted" :disabled="estimator.parts.length>=12" @click="estimator.parts.push({perSet:1,good:null})">افزودن جزء</button>
         <button type="button" :disabled="calculated===null" @click="applyEstimate">ثبت {{num(calculated)}} ست سالم</button>
         <button type="button" class="muted" @click="estimator=null">بستن</button>
        </div>
       </div>
      </div>
      <button type="button" class="muted" :disabled="s.logs.length>=62" @click="addLog(s)">＋ ثبت یک شیفت</button>
     </fieldset>
     <label class="check"><input v-model="row.confirmed" :disabled="busy||!row.steps.length" type="checkbox" /> همهٔ مراحل لازم را به ترتیب وارد کردم.</label>
     <button type="button" :disabled="busy||!row.steps.length||!row.unit" @click="save">ذخیره گزارش</button>
     <small v-if="changed" class="dirty">تغییرات ذخیره نشده‌اند.</small>
    </section>
    <section class="panel" v-if="report">
     <h2>گزارش ظرفیت</h2>
     <p v-if="changed">برای دیدن برآورد معتبر، تغییرات را ذخیره کنید.</p>
     <template v-else>
      <p v-if="report.capacity!==null"><strong>{{num(report.capacity)}} {{unitName}} در ماه</strong> · گلوگاه: {{report.bottleneck}}</p>
      <p v-else>ظرفیت نهایی هنوز قابل محاسبه نیست. واحد محصول را انتخاب کنید، مسیر را تأیید کنید و عملکرد و زمان ماهانهٔ هر مرحله را وارد کنید.</p>
      <div class="results">
       <div v-for="s in report.stages" :key="s.name" class="result">
        <strong>{{s.name}}</strong><span>ثبت: {{num(s.count)}} شیفت</span><span>سالم: {{num(s.good)}} · ضایعات: {{num(s.waste)}}</span><span>سالم به‌ازای ۸ نفر-ساعت مفید: {{num(s.dayRate)}}</span><span>سهم ظرفیت این مرحله به واحد محصول نهایی: {{num(s.finalLimit)}}</span>
       </div>
      </div>
      <small>این برآورد برای همین کالا و همین زمان اختصاص‌یافته است؛ ظرفیت کالاها جمع‌پذیر نیست. نرخ خروجی مشاهده‌شده را با همین چیدمان نیرو و دستگاه به کار ببرید.</small>
     </template>
    </section>
   </template>
  </template>
 </main>
</template>
<style scoped>
.cap{max-width:1080px;margin:0 auto;padding:16px;line-height:1.75;color:#142f37}.cap header,.panel{background:#fff;border:1px solid #d5e0e1;border-radius:14px;padding:18px;margin-block:12px}.cap header{background:#e8f4f2}.cap h1,.cap h2{margin:4px 0}.cap p{margin:4px 0 12px}.notice{padding:8px 12px;background:#edf7f6;border-radius:8px}.controls,.actions,.log{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.cap input,.cap select,.cap button{font:inherit;border:1px solid #aebfc2;border-radius:8px;padding:6px 10px;background:#fff;min-height:42px}.cap label{display:flex;flex-direction:column;gap:4px}.cap button{background:#145e57;color:white;cursor:pointer}.cap button.muted{background:#eef6f5;color:#16463f}.cap button:disabled{opacity:.55;cursor:default}.cap a{color:#145e57}.cap fieldset{margin-block:14px;border:1px solid #d5e0e1;border-radius:10px;min-width:0}.cap small{color:#425963}.plan{max-width:280px;margin-top:8px}.log{margin-block:10px;padding:8px;background:#f3f7f7;border-radius:8px}.log input{width:93px}.cap .check{flex-direction:row;align-items:center;margin-block:8px}.check input{min-height:0}.dirty{margin-inline-start:8px}.results{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:8px;margin-block:10px}.result{display:grid;gap:4px;background:#f3f7f7;padding:10px;border-radius:8px}@media(max-width:540px){.cap{padding:8px}.cap header,.panel{padding:12px}.controls>label{flex:1 1 100%}.log>label{flex:1 1 40%}.log input{width:100%;min-width:0}}
.planning summary{cursor:pointer;font-weight:bold}
.planning article{border-top:2px solid #087d79;margin-top:1rem;overflow-wrap:anywhere}
.planning .line{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(120px,100%),1fr));gap:8px;align-items:end;margin:12px 0}
.planning .line input,.planning select{width:100%;min-width:0;box-sizing:border-box}
.planning button{margin:4px;white-space:normal}
@media print{.planning button{display:none}}
</style>
