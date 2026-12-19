<script setup>
import {stages, monthOK, capacityReport, normalizeCapacity, completeSetCount} from '../shared/saba-capacity.mjs'
definePageMeta({path:'/dashboard/saba-capacity-report'})
useHead({title:'ثبت عملکرد و ظرفیت تولید صبا', meta:[{name:'robots',content:'noindex, nofollow'}]})
const path='/api/admin/saba-capacity'
const dateParts=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit'}).formatToParts(new Date())
const month=ref(dateParts.find(p=>p.type==='year').value+'-'+dateParts.find(p=>p.type==='month').value)
const workshop=ref('1'), product=ref(''), products=ref([]), row=ref(null), rev=ref(0), allowed=ref(false)
const message=ref(''), busy=ref(false), changed=ref(false), selected=ref('')
const num=n=>n==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:1}).format(n)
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
 if(!r){message.value='تعداد سالم و ضایعات را در واحد انتخاب‌شده برای همهٔ شیفت‌ها وارد کنید. روز و شیفت تکراری در یک مرحله مجاز نیست.';return}
 const res=await $fetch(path,{method:'POST',body:{row:r,revision:rev.value}})
 row.value=res.row;rev.value=res.revision;changed.value=false
 message.value='گزارش ذخیره شد.'
})
function add(){if(!options.value.includes(selected.value))return;row.value.steps.push({name:selected.value,plan:null,logs:[]});selected.value='';row.value.confirmed=false;changed.value=true}
function move(i,d){const a=row.value.steps;if(i+d<0||i+d>=a.length)return;[a[i],a[i+d]]=[a[i+d],a[i]];row.value.confirmed=false;changed.value=true}
function removeStage(i){if(row.value.steps[i].logs.length&&!confirm('مرحله و ردیف‌های آن از نسخهٔ در حال ویرایش حذف شوند؟'))return;row.value.steps.splice(i,1);row.value.confirmed=false;changed.value=true}
function setUnit(e){row.value.unit=e.target.value||null;row.value.confirmed=false;estimator.value=null;changed.value=true}
function addLog(s){if(s.logs.length>=62)return;s.logs.push({day:null,shift:1,minutes:null,stop:0,good:null,waste:0,goodSets:null,wasteSets:null});changed.value=true}
function setNumber(obj,key,e){const value=e.target.value;obj[key]=value===''?null:Number(value);changed.value=true}
function estimate(s,k){estimator.value={step:s.name,log:s.logs[k],parts:[{perSet:1,good:null},{perSet:1,good:null}]}}
function applyEstimate(){if(calculated.value===null)return;estimator.value.log.goodSets=calculated.value;changed.value=true;estimator.value=null}
</script>
<template>
 <main dir="rtl" class="cap">
  <header><NuxtLink to="/dashboard">بازگشت به مدیریت</NuxtLink><h1>ظرفیت تولید صبا</h1><p>ثبت عملکرد آخر شیفت و برآورد ظرفیت ماهانهٔ هر کالا</p></header>
  <p v-if="message" role="status" class="notice">{{message}}</p>
  <p v-if="!allowed && !busy" class="panel">برای باز کردن گزارش با حساب مدیر وارد شوید. <NuxtLink to="/dashboard">رفتن به مدیریت</NuxtLink></p>
  <template v-if="allowed">
   <form class="panel controls" @submit.prevent="open">
    <label>کارگاه<select v-model="workshop" @change="loadList"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label>
    <label>ماه شمسی<input v-model.trim="month" placeholder="۱۴۰۵-۰۹" @change="loadList" required /></label>
    <label>نام یا کد کالا<input v-model.trim="product" list="saba-capacity-products" maxlength="100" placeholder="مثلاً گان بیمار تک" required /></label>
    <datalist id="saba-capacity-products"><option v-for="name in products" :key="name" :value="name" /></datalist>
    <button :disabled="busy" type="submit">باز کردن / ساخت گزارش</button>
    <label v-if="products.length">گزارش‌های ثبت‌شده<select v-model="product"><option disabled value="">انتخاب کالا</option><option v-for="name in products" :key="name">{{name}}</option></select></label>
   </form>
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
       <label>روز ماه<input type="number" min="1" max="31" :value="l.day" @input="setNumber(l,'day',$event)" /></label>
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
</style>
