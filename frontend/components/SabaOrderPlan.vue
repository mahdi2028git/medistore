<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {digits,solar,tehranToday,monthDates} from '../shared/saba-survey.mjs'
import {computeOrderPlan,progressAsOf,quantity,monthCalendar} from '../shared/saba-order-plan.mjs'

const props=defineProps({data:{type:Object,required:true},catalog:{type:Array,required:true},shop:{type:String,required:true}})
const today=tehranToday()
const start=computed(()=>props.data.start)
const month=computed(()=>start.value.slice(0,7))
const dates=computed(()=>monthDates(start.value))
const defaultFrom=()=>today.slice(0,7)===month.value?today:start.value
if(!props.data.orderPlan){
 props.data.orderPlan={from:defaultFrom(),closed:[],rows:[],allocationsConfirmed:false}
 if(!props.data.jobs.length&&!props.data.checked)props.data.days=monthCalendar(start.value,[],props.data.orderPlan.from).days
}
const plan=computed(()=>props.data.orderPlan)
const history=ref([]),actual=ref([]),historyMonth=ref(''),loaded=ref(false),busy=ref(false),error=ref(''),selectedDay=ref(today.slice(0,7)===month.value?today:start.value),search=ref(''),pick=ref(''),closure=ref('')
const same=(a,b)=>String(a.code)===String(b.code)&&a.unit===b.unit
const items=computed(()=>props.catalog.filter(g=>String(g.shop)===String(props.shop)&&['عدد','ست'].includes(g.basis)))
const options=computed(()=>items.value.filter(g=>!plan.value.rows.some(r=>String(r.code)===String(g.code))&&digits(g.code+' '+g.name).toLowerCase().includes(digits(search.value).toLowerCase())))
const f=n=>n===null||n===undefined||n===''?'ثبت نشده':typeof n==='number'?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n):String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const stage={11:'برش کارگاه ۱',12:'چرخ‌کار کارگاه ۱',13:'دوخت و بسته‌بندی کارگاه ۱',21:'برش کیف',22:'دوخت کیف',31:'برش و گلدوزی',32:'دوخت و دکمه',33:'اتو و بسته‌بندی',41:'برش/بسته‌بندی رول','13-W2':'دوخت و بسته‌بندی کارگاه ۲'}
const stageLabel=r=>stage[r.station]||r.station
const actualType=r=>r.recordType==='packing-approval'?'تأیید نهایی':r.recordType==='packing-report'?'بسته‌بندی گزارش‌شده':'تحویل مرحله'

async function load(){
 busy.value=true;error.value='';history.value=[];actual.value=[];loaded.value=false
 try{
  const d=await $fetch('/api/admin/saba-monthly-orders',{query:{month:month.value,workshop:String(props.shop)},cache:'no-store',retry:0})
  if(d.month!==month.value||d.workshop!==String(props.shop)||d.truncated)throw Error('scope')
  history.value=d.history.filter(r=>items.value.some(g=>String(g.code)===String(r.code)&&g.basis===r.unit))
  actual.value=d.actual;historyMonth.value=d.historyMonth;loaded.value=true
  if(!plan.value.historyInitialized&&!plan.value.rows.length&&history.value.length){addHistory();plan.value.historyInitialized=true}
 }catch{error.value='داده خصوصی سفارش یا گزارش زنده دریافت نشد؛ نبود داده صفر نیست.'}
 finally{busy.value=false}
}
onMounted(load)
function add(code){
 const g=items.value.find(g=>String(g.code)===String(code));if(!g||plan.value.rows.some(r=>String(r.code)===String(code)))return
 plan.value.rows.push({code:String(g.code),name:g.name,unit:g.basis,actual:{}});plan.value.allocationsConfirmed=false;pick.value='';search.value=''
}
function addHistory(){for(const r of history.value)add(r.code)}
function remove(row){if(confirm('فقط از پیش‌نویس این ماه حذف شود؟')){plan.value.rows=plan.value.rows.filter(x=>x!==row);plan.value.allocationsConfirmed=false}}
function closeDay(){
 const n=quantity(closure.value,31),d=n===null?null:solar(month.value+'/'+n)
 if(d&&dates.value.includes(d)&&!plan.value.closed.includes(d)){plan.value.closed.push(d);plan.value.allocationsConfirmed=false;closure.value=''}
}
function reopenDay(d){plan.value.closed=plan.value.closed.filter(x=>x!==d);plan.value.allocationsConfirmed=false}
function changeStart(){plan.value.allocationsConfirmed=false;if(!dates.value.includes(selectedDay.value))selectedDay.value=plan.value.from}
function actualReport(row,date){return actual.value.filter(x=>same(x,row)&&x.date===date&&x.recordType==='packing-approval')}
const withActual=computed(()=>({...plan.value,rows:plan.value.rows.map(r=>{
 const merged={}
 for(const d of dates.value){
  const saved=r.actual?.[d],x=actualReport(r,d)
  if(saved)merged[d]={...saved,finish:saved.finishVerified===true?saved.finish:null}
  if(x.length)merged[d]={...(merged[d]||{}),finish:x.reduce((n,a)=>n+a.quantity,0),finishVerified:true}
 }
 return {...r,actual:merged}
})}))
const report=computed(()=>computeOrderPlan(withActual.value,start.value,history.value))
const day=computed(()=>solar(selectedDay.value))
const progressDate=computed(()=>day.value&&day.value<today?day.value:today.slice(0,7)===month.value?today:today<start.value?null:day.value)
const detail=computed(()=>actual.value.filter(r=>r.date===day.value))
const visible=computed(()=>report.value.result.map(r=>({...r,progress:progressAsOf(r,progressDate.value),daily:r.byDay.find(d=>d.date===day.value),row:plan.value.rows.find(x=>same(x,r))})))
const decadeDays=computed(()=>[1,2,3].map(n=>report.value.calendar.days.filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===n).length))
function setActual(row,field,value){
 if(!day.value||day.value>today||!dates.value.includes(day.value))return
 if(!row.actual)row.actual={}
 if(!row.actual[day.value])row.actual[day.value]={}
 row.actual[day.value][field]=value
 if(field==='finish')row.actual[day.value].finishVerified=false
}
function confirmFinish(row,checked){if(!day.value||day.value>today||quantity(row.actual?.[day.value]?.finish)===null)return;row.actual[day.value].finishVerified=checked}
function observed(row){
 const grouped=new Map()
 for(const r of actual.value.filter(x=>same(x,row)&&x.recordType==='packing-approval'&&x.date<=today)){
  grouped.set(r.date,(grouped.get(r.date)||0)+r.quantity)
 }
 return grouped.size?{days:grouped.size,mean:[...grouped.values()].reduce((s,n)=>s+n,0)/grouped.size}:null
}
const rowFields=[
 ['regular','سفارش مستمر'],['special','سفارش ویژه'],['freeFinished','موجودی آزاد محصول نهایی (تأییدشده)'],
 ['openingCut','برش آماده اول برنامه (معادل واحد کامل)'],['lead','زمان تأمین برش (روز کاری)'],['safety','ذخیره اطمینان (روز)'],['review','فاصله بازبینی (روز)'],
 ['min','حداقل برش (اختیاری)'],['max','حداکثر برش (اختیاری)'],['carry','ذخیره برش ماه آینده (اختیاری)'],
 ['cutCap','ظرفیت تخصیص‌یافته برش در روز'],['finishCap','ظرفیت تخصیص‌یافته نهایی در روز']
]
// Recompute the advanced worksheet's internal calendar from the same
// company closure dates. It still requires a separate route approval.
watch(()=>JSON.stringify([plan.value.closed,plan.value.from]),()=>{
 const cal=monthCalendar(start.value,plan.value.closed,plan.value.from)
 props.data.days=cal.days;props.data.checked=false
})
</script>
<template>
 <section class="order-plan" dir="rtl">
  <div class="hero">
   <div><p>توسعه تجهیز صبا</p><h2>برنامه تولید کارگاه {{f(shop)}} | {{f(month)}}</h2><p>سفارش، برش آماده، تولید نهایی و پیشرفت در یک صفحه</p></div>
   <button type="button" class="secondary" :disabled="busy" @click="load">{{busy?'در حال بررسی…':'به‌روزرسانی داده واقعی'}}</button>
  </div>
  <div class="line report-links">
   <a :href="'/surveys?workshop='+shop">ثبت گزارش هر روز · فرم گوگل کارگاه {{f(shop)}}</a>
   <a :href="'/dashboard/saba-daily-report?workshop='+shop">ثبت گزارش در سایت</a>
  </div>
  <p>برای هر گزارش فقط یکی از فرم‌ها را استفاده کنید. پاسخ گوگل تا تطبیق و ثبت در سایت خودکار در آمار تأییدشده حساب نمی‌شود.</p>
  <div class="kpis">
   <article><span>روز کاری ماه</span><strong>{{report.calendar.known?f(report.calendar.all.length):'نامعلوم'}}</strong></article>
   <article><span>روز کاری برنامه</span><strong>{{report.calendar.known?f(report.calendar.days.length):'نامعلوم'}}</strong></article>
   <article><span>دهه اول / دوم / سوم</span><strong>{{report.calendar.known?decadeDays.map(f).join(' / '):'نامعلوم'}}</strong></article>
   <article><span>کالاهای برنامه</span><strong>{{f(visible.length)}}</strong></article>
  </div>
  <p v-if="report.calendar.reason" class="warning" role="alert">{{report.calendar.reason}}</p>
  <p v-if="error" class="warning" role="alert">{{error}}</p>
  <p v-else-if="loaded&&!history.length" class="warning">سفارش تولید ماه قبل در منبع خصوصی ثبت نشده یا برای این کالاها موجود نیست.</p>
  <p v-else-if="loaded" class="status">سابقه سفارش تولید {{f(historyMonth)}}: {{f(history.length)}} کالا. مقدار درخواستی سفارش تولید، نه فروش یا تولید انجام‌شده.</p>
  <details class="settings">
   <summary>تنظیمات تقویم و شروع برنامه</summary>
   <label>روز شروع برنامه (گذشته به‌عنوان کار انجام‌شده فرض نمی‌شود)<select v-model="plan.from" @change="changeStart"><option v-for="d in dates" :value="d" :key="d">{{f(d)}}</option></select></label>
   <p>تعطیلی رسمی و پنجشنبه و جمعه خودکار حذف می‌شود. فقط تعطیلی مازاد شرکت در اینجا اضافه شود.</p>
   <div class="line"><label>شماره روز تعطیل اضافی<input v-model="closure" inputmode="numeric" placeholder="مثلاً ۱۶"></label><button type="button" @click="closeDay">افزودن تعطیلی</button></div>
   <div class="line"><button v-for="d in plan.closed" :key="d" type="button" class="secondary" @click="reopenDay(d)">{{f(d)}} ×</button></div>
  </details>
  <div class="add-box">
   <h3>کالا و سفارش</h3>
   <p>اگر بازرگانی اعلام نکرده، برنامه موقت از سفارش تولید ماه قبل تهیه می‌شود. در صورت اعلام سفارش صفر، هر دو مقدار را صفر ثبت کنید.</p>
   <div class="line"><label>جستجوی کالا<input v-model="search" placeholder="نام یا کد"></label><label>انتخاب کالا<select v-model="pick"><option value="">انتخاب کنید</option><option v-for="g in options" :key="g.code" :value="g.code">{{g.code}} · {{g.name}}</option></select></label><button type="button" :disabled="!pick" @click="add(pick)">افزودن</button><button type="button" class="secondary" :disabled="!history.length" @click="addHistory">انتخاب کالاهای سفارش تولید ماه قبل</button></div>
  </div>
  <div v-if="visible.length" class="results">
   <label class="shared"><input type="checkbox" v-model="plan.allocationsConfirmed">تخصیص منابع مشترک بین این کالاها را تأیید کردم؛ نرخ‌های هر کالا ظرفیت مستقل کل کارگاه نیستند.</label>
   <div class="datebar"><h3>جزئیات روز و پیشرفت</h3><label>تاریخ انتخابی<select v-model="selectedDay"><option v-for="d in dates" :key="d" :value="d">{{f(d)}}</option></select></label></div>
   <p v-if="!report.calendar.days.includes(day)" class="warning">روز تعطیل یا خارج از بازه برنامه است؛ هدف تعیین نشده، گزارش واقعی در صورت وجود جدا نمایش داده می‌شود.</p>
   <p>هدف و پیشرفت به تفکیک کالا و واحد است؛ ست و عدد جمع نمی‌شوند. درصد جبران فقط با ثبت تمام روزهای گذشته محاسبه می‌شود.</p>
   <article v-for="r in visible" :key="r.code" class="product">
    <header><div><h3>{{r.name}}</h3><span>{{r.code}} | {{r.unit}}</span></div><b class="badge">{{r.demand.source}}</b></header>
    <div class="mini"><div><span>هدف باقیمانده ماه</span><strong>{{f(r.demand.target)}}</strong></div><div><span>برش آماده موردنیاز</span><strong>{{f(r.cut)}}</strong></div><div><span>ذخیره ماه آینده</span><strong>{{f(r.buffer.carry)}}</strong></div><div><span>سقف ظرفیت نهایی</span><strong>{{f(r.finishCapacity)}}</strong></div></div>
    <p v-if="r.demand.reason" class="warning">{{r.demand.reason}}</p>
    <p v-if="r.finishShortfall>0||r.cutShortfall>0" class="warning">کسری ظرفیت نهایی {{f(r.finishShortfall)}} · برش {{f(r.cutShortfall)}}</p>
    <p v-else-if="!r.readyForReview" class="warning">آزادسازی سفارش قطعی نیست؛ تقاضا، موجودی آزاد، ذخیره و ظرفیت تخصیص‌یافته را بررسی کنید.</p>
    <p v-if="r.firstCutShortage" class="warning">کمبود برش آماده برای هدف نهایی از {{f(r.firstCutShortage.date)}}: {{f(r.firstCutShortage.qty)}} {{r.unit}}. زمان برش را جلوتر بیاورید یا هدف را بازبینی کنید.</p>
    <div class="periods"><div v-for="d in r.decade" :key="d.decade"><span>دهه {{f(d.decade)}} ({{f(d.days)}} روز)</span><b>نهایی {{f(d.finish)}}</b><small>برش {{f(d.cut)}}</small></div></div>
    <div class="daystrip">
     <div><span>هدف نهایی روز</span><b>{{f(r.daily?.finish)}}</b><span>واقعی {{f(actualReport(r.row,day).length?actualReport(r.row,day).reduce((s,a)=>s+a.quantity,0):quantity(r.row.actual?.[day]?.finish))}}</span><small>{{actualReport(r.row,day).length?'تأیید نهایی سایت':'پیش‌نویس سرپرست یا ثبت‌نشده'}}</small></div>
     <div><span>هدف برش آماده روز</span><b>{{f(r.daily?.cut)}}</b><span>واقعی {{f(quantity(r.row.actual?.[day]?.cut))}}</span><small>معادل واحد کامل، نه جزء ست</small></div>
     <div><span>پیشرفت ماه</span><b>{{r.progress.percent===null?'ثبت نشده':f(r.progress.percent)+'٪'}}</b><progress v-if="r.progress.percent!==null" :value="Math.min(100,r.progress.percent)" max="100"></progress><small>{{r.progress.complete?'کامل تا روز بررسی':'ثبت‌های موجود؛ روزهای بدون گزارش نامعلوم'}}</small></div>
    </div>
    <div class="progressgrid">
     <p>تا روز بررسی: هدف {{f(r.progress.target)}}، واقعی ثبت‌شده {{f(r.progress.actual)}}، اختلاف {{f(r.progress.variance)}}</p>
     <p>دهه جاری: هدف سپری‌شده {{f(r.progress.decadeTarget)}}، واقعی {{f(r.progress.decadeActual)}}، اختلاف {{f(r.progress.decadeVariance)}}</p>
     <p>نرخ واقعی روزهای کامل {{f(r.progress.currentRate)}}؛ لازم تا پایان {{f(r.progress.remainingRate)}} در روز؛ تغییر لازم {{r.progress.requiredIncrease===null?'نامعلوم':f(r.progress.requiredIncrease)+'٪'}}</p>
    </div>
    <details>
     <summary>ثبت/اصلاح واقعی روز انتخابی در پیش‌نویس</summary>
     <p>ثبت سایت تغییر نمی‌کند؛ ۰ فقط وقتی کار انجام نشده و شمارش تأیید شده است.</p>
     <div class="line"><label>برش آماده واقعی<input inputmode="numeric" :disabled="day>today" :value="r.row.actual?.[day]?.cut??''" @input="setActual(r.row,'cut',$event.target.value)"></label><label>نهایی واقعی (سرپرست)<input inputmode="numeric" :disabled="day>today||actualReport(r.row,day).length>0" :value="actualReport(r.row,day).length?actualReport(r.row,day).reduce((s,a)=>s+a.quantity,0):r.row.actual?.[day]?.finish??''" @input="setActual(r.row,'finish',$event.target.value)"></label></div>
     <label v-if="!actualReport(r.row,day).length"><input type="checkbox" :checked="r.row.actual?.[day]?.finishVerified===true" :disabled="day>today||quantity(r.row.actual?.[day]?.finish)===null" @change="confirmFinish(r.row,$event.target.checked)">شمارش نهایی سرپرست برای این روز تأیید شد؛ در پیشرفت محلی لحاظ شود.</label>
    </details>
    <details>
     <summary>سفارش‌، ذخیره برش و ظرفیت این کالا</summary>
     <p v-if="r.demand.prior">سفارش تولید ماه قبل {{f(r.demand.prior.raw)}}؛ {{r.demand.prior.source}}<template v-if="r.demand.prior.records">، {{f(r.demand.prior.records)}} سفارش؛ تا {{f(r.demand.prior.asOf)}}</template></p>
     <div v-else class="line"><label>تعداد سفارش تولید ماه قبل (مستند)<input v-model="r.row.priorManual" inputmode="numeric"></label><label>منبع سند / دوره<input v-model="r.row.priorSource" maxlength="160"></label></div>
     <label><input type="checkbox" v-model="r.row.submitted" @change="plan.allocationsConfirmed=false">بازرگانی هر دو مقدار را اعلام و تأیید کرده است</label>
     <div class="grid"><label v-for="[key,title] in rowFields" :key="key">{{title}}<input v-model="r.row[key]" inputmode="numeric" @input="r.row.capacityConfirmed=false;plan.allocationsConfirmed=false"></label></div>
     <p>حداقل پیشنهادی {{f(r.buffer.suggestionMin)}}؛ حداکثر پیشنهادی {{f(r.buffer.suggestionMax)}}. {{r.buffer.reason}}</p>
     <p v-if="observed(r.row)">میانگین گزارش تأیید نهایی {{f(observed(r.row).mean)}} در {{f(observed(r.row).days)}} روز دارای ثبت؛ نرخ اختصاص‌یافته هنوز تأیید نشده است.</p>
     <label><input type="checkbox" v-model="r.row.capacityConfirmed">ظرفیت برش و نهایی این کالا در سهم منابع واقعی/برآورد سرپرست تأیید شد</label>
     <button type="button" class="secondary" @click="remove(r.row)">حذف مدل از پیش‌نویس</button>
    </details>
   </article>
  </div>
  <section class="stage-details"><h3>گزارش واقعی ایستگاه‌ها در روز {{f(day)}}</h3><p v-if="!detail.length">گزارش واقعی این روز در داده سایت دریافت نشده است؛ نتیجه واقعی نامعلوم است.</p>
   <div v-for="r in detail" :key="[r.code,r.station,r.recordType,r.unit].join('/')" class="stage-row"><span>{{r.name||r.code}} | {{r.code}}</span><small>{{stageLabel(r)}} · {{actualType(r)}}</small><strong>{{f(r.quantity)}} {{r.unit}}</strong></div>
   <p>قطعات برش و تحویل‌های میانی به‌تنهایی تولید نهایی یا ست کامل محسوب نمی‌شوند.</p>
  </section>
 </section>
</template>
<style scoped>
.order-plan{color:#173b43;font:inherit;line-height:1.75}.hero{background:linear-gradient(125deg,#113e4a,#08716b);color:white;border-radius:20px;padding:20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.hero h2,.hero p{margin:0}.hero p{font-size:.9em;color:#d4ede9}.report-links{margin-top:12px}.report-links a{padding:10px 12px;border-radius:9px;background:#13675e;color:white;min-height:44px;text-decoration:none}.report-links a:last-child{background:#e1eeec;color:#174e4a}.kpis,.mini,.periods,.daystrip,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px}.kpis{margin:14px 0}.kpis article,.mini>div,.periods>div,.daystrip>div{background:#eef7f6;border:1px solid #d6e8e5;border-radius:12px;padding:10px;display:flex;flex-direction:column;min-width:0}.kpis strong,.mini strong,.daystrip b{font-size:1.3rem;color:#12534e}.kpis span,.mini span,.daystrip span{font-size:.88rem}.warning{background:#fff3dc;color:#82500c;padding:8px 10px;border-radius:8px}.status{background:#e5f4ed;color:#145344;padding:8px}.settings,.add-box,.stage-details,.product{padding:14px;border:1px solid #d6e5e3;border-radius:16px;background:#fff;margin:14px 0}.line{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.line label{flex:1 1 190px}.line button{flex:0 1 auto}.datebar,.product header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.datebar label{min-width:165px}.product header h3{margin:0}.badge{background:#e4eeff;color:#254d79;font-size:.85em;border-radius:20px;padding:5px 10px}.periods,.daystrip{margin-top:10px}.periods>div{background:#f0f3f8}.progressgrid{display:grid;gap:5px;margin:12px 0}.progressgrid p{margin:0;background:#f8fafb;padding:6px;border-radius:6px}.stage-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;border-bottom:1px solid #dde7e7;flex-wrap:wrap}.stage-row small{color:#50696c}.shared{display:flex;gap:8px;padding:8px 12px;background:#f5f7fb;border-radius:12px}.order-plan label{display:block;font-size:.9em}.order-plan input:not([type=checkbox]),.order-plan select{box-sizing:border-box;display:block;width:100%;min-width:0;min-height:44px;border:1px solid #adc7c4;border-radius:9px;padding:8px;font:inherit;font-size:16px;background:white}.order-plan button{font:inherit;border:0;border-radius:9px;background:#13675e;color:white;min-height:44px;padding:8px 12px;cursor:pointer}.order-plan button:disabled{opacity:.55}.order-plan .secondary{background:#e1eeec;color:#174e4a}.order-plan details{border-top:1px solid #e0eceb;padding-top:8px;margin-top:8px}.order-plan summary{cursor:pointer;font-weight:700;color:#11635b}.order-plan progress{width:100%;accent-color:#08716b}.order-plan p{margin:8px 0}.product h3{font-size:1.05rem}@media(max-width:500px){.hero,.product,.settings,.add-box{padding:11px}.kpis{grid-template-columns:1fr 1fr}.line>*{flex:1 1 100%!important}.mini,.daystrip,.periods{grid-template-columns:1fr 1fr}.product header{align-items:flex-start}}@media print{.order-plan button,.order-plan details,.add-box,.datebar label,.shared{display:none!important}.hero{color:#173b43;background:white}.hero p{color:#173b43}.product{break-inside:avoid}}
</style>
