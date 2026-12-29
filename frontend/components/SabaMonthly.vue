<script setup>
import SabaSearchCombobox from './SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import {ref,computed,watch,onMounted,onBeforeUnmount,nextTick,useId} from 'vue'
import SabaFields from './SabaFields.vue'
import SabaOrderPlan from './SabaOrderPlan.vue'
import SabaAllWorkshopsCalendar from './SabaAllWorkshopsCalendar.vue'
import SabaTargetCalendarBoard from './SabaTargetCalendarBoard.vue'
import {officialCalendarKnown} from '../shared/saba-period.mjs'
import {digits,solar,tehranToday,monthDates} from '../shared/saba-survey.mjs'
import {isPlanningHoliday as isSabaHoliday} from '../shared/saba-order-plan.mjs'
import {combined,patientWear} from '../shared/saba-pack.mjs'
import {openLocal,saveLocal} from '../shared/saba-local.mjs'
import {withDays} from '../shared/saba-day.mjs'
import {openMonthlyDraft,monthlyScope} from '../shared/saba-monthly-draft.mjs'
import {monthStart,pipeline,observations,computeMonth,count} from '../shared/saba-monthly.mjs'
const productPickerId='monthly-product-'+useId()
const props=defineProps(['catalog','snapshot','account','initialShop','initialMonth','standalone','settingsMode','publicSnapshot','allowedShops','statusSnapshot','initialAll'])
const emit=defineEmits(['back'])
const steps=['ماه و تقویم','کالا و هدف','ظرفیت و منابع','اجزا و برش','ترتیب و هم‌زمانی','مرور و چاپ']
const step=ref(0),selected=ref(0),shop=ref(props.initialShop||''),month=ref(monthStart(typeof props.initialMonth==='string'?props.initialMonth:'')?.slice(0,7)||tehranToday().slice(0,7)),note=ref(''),pass=ref(''),busy=ref(false),editing=ref(false),saving=ref(''),anchor=ref(null)
const planView=ref(props.publicSnapshot||props.initialAll?'actual':'assign'),targetAssignments=ref([]),targetAssignmentRevision=ref(null),statusBoard=ref(null),boardDirty=ref(false)
function onBoardLoaded(state){targetAssignments.value=state.rows;targetAssignmentRevision.value=state.revision;statusBoard.value=state}
const autoMode=ref(false),advanced=ref(false),readOnly=computed(()=>!!props.standalone&&!props.settingsMode)
function restart(){if(!dirty||confirm('تغییرات ذخیره نشده است. ادامه می‌دهید؟'))reset()}
function editTarget(event){
 if(!job.value)return
 if(event.target.closest('label')?.textContent.includes('هدف ماه')){
  job.value.cutsOK=false
  for(const c of job.value.cutRows)c.waste=null
 }
}
function removeModel(){if(confirm('فقط از برنامهٔ ماه حذف شود؟')){data.value.jobs.splice(selected.value,1);selected.value=0}}
function calendarLine(d){
 if(!data.value.checked)return 'تقویم تأیید نشده'
 if(isSabaHoliday(d)||!data.value.days.includes(d))return 'تعطیل'
 for(const r of report.value.result){
  const day=r.schedule.find(a=>a.date===d)
  if(day)return r.j.name+' · '+fa(day.qty)+' '+r.j.unit
 }
 return 'بدون تخصیص'
}
const initial=()=>({version:1,resources:[],daily:{},jobs:[],days:[],start:'',checked:false})
const data=ref(initial()),job=computed(()=>data.value.jobs[selected.value])
const start=computed(()=>monthStart(month.value))
const scope=computed(()=>monthlyScope(shop.value,start.value))
if(props.publicSnapshot&&props.standalone&&scope.value){data.value={...initial(),start:start.value,monthlyScope:scope.value,days:monthDates(start.value).filter(day=>!isSabaHoliday(day))};editing.value=true}
// Session-memory only: never store these drafts unencrypted on this device.
const allowAll=computed(()=>props.standalone&&!props.settingsMode&&props.allowedShops?.length===2)
const allMode=ref(allowAll.value&&props.initialAll===true)
const sessionDrafts=new Map(),selectShop=ref(allMode.value?'all':shop.value||'1'),selectMonth=ref(month.value)
const selectScope=computed(()=>monthlyScope(selectShop.value==='all'&&allowAll.value?shop.value||props.allowedShops[0]:selectShop.value,monthStart(selectMonth.value)))
function rememberSession(){if(props.settingsMode&&editing.value&&scope.value)sessionDrafts.set(scope.value,clone({...data.value,monthlyStep:step.value}))}
async function switchScope(){
 if(!selectScope.value||busy.value)return
 if(selectShop.value==='all'&&allowAll.value){allMode.value=true;return}
 allMode.value=false
 if(editing.value&&selectScope.value===scope.value)return
 if(boardDirty.value&&!confirm('تغییرات ذخیره نشده‌اند. ماه یا کارگاه عوض شود؟')){selectShop.value=shop.value;selectMonth.value=month.value;return}
 targetAssignments.value=[];targetAssignmentRevision.value=null;statusBoard.value=null;boardDirty.value=false
 rememberSession();reset();shop.value=selectShop.value;month.value=monthStart(selectMonth.value).slice(0,7);selectMonth.value=month.value
 await begin()
}
function changeMonth(offset){const date=monthStart(selectMonth.value);if(!date)return;let [y,m]=date.split('/').map(Number);m+=offset;if(m===0){m=12;y--}if(m===13){m=1;y++}selectMonth.value=y+'/'+String(m).padStart(2,'0');switchScope()}
const dates=computed(()=>monthDates(data.value.start))
const options=computed(()=>props.catalog.filter(g=>String(g.shop)===shop.value))
const productQuery=ref(''),productOptions=computed(()=>rankProducts(options.value,productQuery.value))
const account=computed(()=>typeof props.account==='string'&&/^[a-zA-Z0-9_-]{16,120}$/.test(props.account)?props.account:null)
const model=computed(()=>options.value.find(g=>String(g.code)===job.value?.code))
const fa=n=>n==null||n===''?'ثبت نشده':String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const clone=x=>JSON.parse(JSON.stringify(x))
const numeric=(key,label)=>[key,label,'n']
const profile=ref(null)
const cutRows=j=>(j.cutRows||[]).map(c=>profile.value?.cutResult(c,j.target)||{...c,minutes:null})
const report=computed(()=>computeMonth({...data.value,jobs:data.value.jobs.map(j=>({...j,cuts:cutRows(j)}))}))
const sample=computed(()=>job.value&&observations(job.value))
const flow=computed(()=>job.value&&pipeline(job.value,data.value.minutes))
const stages=computed(()=>['آماده‌سازی مواد','برش','دوخت',...(patientWear(model.value)?[combined]:[]),'راسته','زیگزال / سردوز','زیگزاگ','نواردوزی','کش‌دوزی','اتو','رول‌کردن','کنترل کیفیت','بسته‌بندی'])
let handle=null,timer,seq=0,dirty=false
onMounted(async()=>{
 if(props.standalone&&!allMode.value&&scope.value&&!editing.value)await begin()
 if(!props.standalone)try{const url=new URL('/saba-cut.mjs',location.origin).href;profile.value=await import(/* @vite-ignore */ url)}catch{note.value='محاسبه برش دریافت نشد. دوباره تلاش کنید.'}
 window.addEventListener('beforeunload',protect)
})
function protect(e){if(dirty||boardDirty.value){e.preventDefault();e.returnValue=''}}
async function onPlanSaved(){await nextTick();dirty=false;saving.value='تنظیمات برنامه ذخیره شد.'}
onBeforeUnmount(()=>{window.removeEventListener('beforeunload',protect);clearTimeout(timer);handle?.close()})
function reset(){autoMode.value=false;advanced.value=false;clearTimeout(timer);seq++;handle?.close();handle=null;editing.value=false;data.value=initial();step.value=selected.value=0;dirty=false;pass.value='';saving.value=''}
function leave(){
 if(dirty&&!confirm('آخرین تغییرات هنوز ذخیره نشده‌اند. خارج شوید؟'))return
 reset();emit('back')
}
async function persist(){
 clearTimeout(timer)
 if(!handle||!editing.value)return
 const id=++seq
 saving.value='در حال ذخیره…'
 try{
  await handle.save(data.value,step.value)
  if(id===seq){saving.value='پیش‌نویس رمزدار ذخیره شد.';dirty=false}
 }catch{if(id===seq)saving.value='ذخیره انجام نشد. برای حفظ تغییرات فایل بگیرید؛ فضای مرورگر و زبانه‌های دیگر را بررسی کنید.'}
}
watch([data,step],()=>{
 if(!editing.value||readOnly.value)return
 dirty=true
 if(!handle){saving.value=props.settingsMode?'تغییرات تنظیمات هنوز ذخیره نشده است.':props.standalone?'تغییرات این برنامه موقت هستند.':'برای حفظ تغییرات قبل از بستن صفحه فایل رمزدار بگیرید.';return}
 clearTimeout(timer);seq++;saving.value='در انتظار ذخیره…';timer=setTimeout(persist,280)
},{deep:true,flush:'sync'})
function validate(d){
 if(monthlyScope(shop.value,d.start)!==scope.value||d.monthlyScope!==scope.value||!Array.isArray(d.days)||!Number.isInteger(d.monthlyStep)||d.monthlyStep<0||d.monthlyStep>5||!Array.isArray(d.jobs)||d.jobs.some(j=>j.shop!==shop.value||!Array.isArray(j.flow)||!Array.isArray(j.cutRows)||!options.value.some(g=>String(g.code)===j.code&&g.basis===j.unit)))throw Error()
 if(d.monthlyAccount&&d.monthlyAccount!==account.value)throw Error()
 if(d.orderPlan&&(!Array.isArray(d.orderPlan.rows)||d.orderPlan.rows.length>options.value.length||!Array.isArray(d.orderPlan.closed)||d.orderPlan.rows.some(r=>!options.value.some(g=>String(g.code)===String(r.code)&&g.basis===r.unit))))throw Error()
}
async function begin(auto=false,file=null){
 if(!scope.value||busy.value)return
 busy.value=true;note.value=''
 try{
  let d=null
  if(auto){
   if(!account.value)throw Error()
   handle=await openMonthlyDraft({account:account.value,scope:scope.value,passphrase:pass.value,storage:localStorage,lock:navigator.locks?(k,fn)=>navigator.locks.request(k,fn):null})
   d=handle.data
  }else if(file)d=await openLocal(file,pass.value)
  else if(props.settingsMode&&sessionDrafts.has(scope.value))d=clone(sessionDrafts.get(scope.value))
  if(d)validate(d)
  data.value=d?{...d,days:d.days.filter(day=>!isSabaHoliday(day))}:{...initial(),start:start.value,monthlyScope:scope.value,days:monthDates(start.value).filter(day=>!isSabaHoliday(day))}
  step.value=d?.monthlyStep||0;selected.value=0
  autoMode.value=auto;advanced.value=false;editing.value=true
  saving.value=d?'پیش‌نویس باز شد.':auto?'ذخیرهٔ خودکار روشن است.':props.standalone?'برنامه باز شد.':'برای نگهداری، فایل رمزدار بگیرید.'
  if(auto&&!d)await persist()
 }catch{handle?.close();handle=null;note.value='فایل باز نشد. رمز، حساب، کارگاه، ماه و فضای مرورگر را بررسی کنید.'}
 finally{pass.value='';busy.value=false}
}
async function erase(){
 if(!handle||busy.value||!confirm('پیش‌نویس این کارگاه و ماه در مرورگر حذف شود؟'))return
 busy.value=true;clearTimeout(timer);seq++
 try{await handle.remove();reset();note.value='پیش‌نویس مرورگر حذف شد.'}catch{note.value='حذف انجام نشد. زبانه‌های دیگر را بررسی کنید.'}finally{busy.value=false}
}
async function download(){
 const password=pass.value;pass.value=''
 const snapshot=JSON.stringify({...data.value,monthlyStep:step.value})
 try{
  if(password.length>256)throw Error()
  const blob=await saveLocal(JSON.parse(snapshot),password)
  if(blob.size>2000000)throw Error()
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='saba-month-'+shop.value+'-'+data.value.start.slice(0,7).replace('/','-')+'.saba'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  if(snapshot===JSON.stringify({...data.value,monthlyStep:step.value}))dirty=false
  note.value='فایل در حال دانلود است. فایل و رمز را جدا نگه دارید.'
 }catch{note.value='ذخیره نشد. رمز ۱۲ تا ۲۵۶ نویسه و اندازهٔ فایل حداکثر ۲ مگابایت است.'}
}
function add(code,source=props.snapshot){
 const g=options.value.find(g=>String(g.code)===code)
 if(!g)return
 const old=data.value.jobs.findIndex(j=>j.code===code)
 if(old>=0){selected.value=old;return}
 const matches=source.jobs.filter(j=>j.shop===shop.value&&digits(j.code).trim()===code&&j.unit===g.basis)
 const past=matches.length===1?clone(matches[0]):{}
 if(matches.length>1)note.value='این کد چند نوع دارد. سوابق جدا مانده‌اند.'
 const route=(past.steps||[]).map(s=>({name:s.name,people:s.skilled,machines:s.working,rate:s.base===data.value.minutes?s.rate:null}))
 data.value.jobs.push({shop:shop.value,code,name:g.name,unit:g.basis,days:[],steps:[],actual:past.actual||[],logs:past.logs||[],parts:past.parts||[],estimate:past.estimate,packSize:past.packSize,material:past.material,cap:past.cap,flow:route,cutRows:[],materials:[]})
 selected.value=data.value.jobs.length-1
}
async function importFile(e,type){
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 const password=pass.value;pass.value=''
 const j=job.value
 try{
  if(type==='cut'){
   const d=await profile.value.openCut(file,password,model.value)
   if(j!==job.value||!confirm('ردیف‌های برش همین مدل از فایل جایگزین شوند؟'))return
   j.cutRows=d.cuts.map(c=>({...c,waste:d.qty===j.target?c.waste:null}))
   j.cutSource=d.source;j.cutsOK=false
   note.value='ردیف‌های برش وارد شدند. ضایعات و زمان را بررسی کنید.'
  }else{
   const book=await openLocal(file,password)
   if(book.monthlyScope||!book.daily)throw Error()
   const matches=withDays(book).jobs.filter(a=>a.shop===shop.value&&digits(a.code).trim()===j.code&&a.unit===j.unit)
   if(matches.length!==1||j!==job.value)throw Error()
   if(!confirm('سابقهٔ روزهای نهایی همین مدل برای محاسبه جایگزین شود؟'))return
   j.actual=matches[0].actual;j.logs=matches[0].logs
   note.value='سابقهٔ روزانه وارد شد.'
  }
 }catch{note.value='فایل باز نشد. رمز، کد کالا، نوع، واحد و کارگاه را بررسی کنید.'}
}
async function go(n){
 if(n<0||n>5||!editing.value)return
 if(n>step.value&&step.value===1&&!job.value){note.value='یک مدل از فهرست کارگاه انتخاب کنید.';return}
 step.value=n;note.value=''
 if(handle)await persist()
 await nextTick();anchor.value?.scrollIntoView({block:'start'})
}
function printPlan(){window.print()}
</script>
<template>
<section class="monthly" dir="rtl" ref="anchor">
 <div class="controls">
  <button v-if="!standalone" class="back" @click="leave">بازگشت به ثبت روزانه</button>
  <h2 v-if="!standalone||settingsMode">{{settingsMode?'تنظیمات برنامه تولید':standalone?'تقویم و برنامه تولید':'دریافت برنامهٔ ماهانه'}}</h2>
  <div v-if="standalone" class="grid standalone-selectors" aria-label="انتخاب ماه و کارگاه">
   <label>کارگاه<select v-model="selectShop" @change="switchScope" :disabled="busy"><option v-if="allowAll" value="all">همه کارگاه‌ها</option><option v-for="allowedShop in (allowedShops||['1','2'])" :key="allowedShop" :value="allowedShop">کارگاه {{fa(allowedShop)}}</option></select></label>
   <label>ماه شمسی<input v-model="selectMonth" dir="ltr" inputmode="text" placeholder="۱۴۰۵/۱۰" @change="switchScope" :disabled="busy"><small v-if="!selectScope" role="status">ماه را مانند ۱۴۰۵/۱۰ وارد کنید.</small></label>
   <div class="buttons"><button type="button" class="back" @click="changeMonth(-1)" :disabled="busy">ماه قبل</button><button type="button" class="back" @click="changeMonth(1)" :disabled="busy">ماه بعد</button></div>
  </div>
  <template v-if="advanced&&!standalone"><b>گام {{fa(step+1)}} از ۶ · {{steps[step]}}</b>
  <progress :value="step+1" max="6"></progress></template>
  <p v-if="note" role="alert">{{note}}</p>
  <div v-if="standalone&&!settingsMode" class="calendar-mode" role="group" aria-label="نوع تقویم"><button type="button" :class="{active:planView==='assign'}" :aria-pressed="planView==='assign'" @click="planView='assign'">تقویم برنامه‌ریزی</button><button type="button" :class="{active:planView==='actual'}" :aria-pressed="planView==='actual'" @click="planView='actual'">تقویم تولید</button></div>
  <SabaAllWorkshopsCalendar v-if="allMode&&selectScope" :view="planView==='assign'?'plan':'actual'" :month="monthStart(selectMonth).slice(0,7)" :allowed-shops="allowedShops" :status-snapshot="statusSnapshot||publicSnapshot"/><fieldset v-else :disabled="busy">
   <div v-if="!editing||(!standalone&&advanced&&step===0)">
    <div v-if="!standalone" class="grid"><label>کارگاه<select v-model="shop" :disabled="editing"><option value="">انتخاب کنید</option><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label>
    <label>ماه شمسی<input :disabled="editing" v-model="month" placeholder="۱۴۰۵/۰۱"></label></div>
    <template v-if="!editing">
     <button v-if="standalone" :disabled="!scope" @click="begin()">مشاهده برنامه و تقویم ماه</button>
     <p v-if="standalone&&!readOnly">تغییرات این صفحه موقت‌اند؛ گزارش‌های واقعی از ثبت‌های موجود خوانده می‌شوند.</p>
     <template v-if="!standalone">
     <p>پیش‌نویس خصوصی است. رمز حداقل ۱۲ نویسه دارد و بازیابی نمی‌شود. فقط در همین دستگاه ذخیره می‌شود.</p>
     <label>رمز برای بازگشایی یا ذخیرهٔ خودکار<input type="password" autocomplete="off" maxlength="256" v-model="pass"></label>
     <button v-if="account" :disabled="!scope||pass.length<12" @click="begin(true)">باز کردن یا ایجاد پیش‌نویس رمزدار در مرورگر</button>
     <p v-else>حساب تأیید نشده؛ ذخیره خودکار خاموش است. قبل از بستن صفحه فایل رمزدار بگیرید.</p>
     <button :disabled="!scope" @click="begin()">شروع برنامه با ذخیرهٔ فایل</button>
     <label>باز کردن فایل ماه با رمز<input :disabled="!scope||pass.length<12" type="file" accept=".saba" @change="begin(false,$event.target.files[0]);$event.target.value=''"></label>
     </template>
    </template>
    <template v-else>
     <p>{{fa(data.days.length)}} تقویم، تعطیلی رسمی و پنجشنبه و جمعه را کنار می‌گذارد. تعطیلی‌های دیگر را در برنامه تولید اضافه کنید.</p>
     <p v-if="!officialCalendarKnown(data.start.slice(0,7).replace('/','-'))" role="alert">تقویم رسمی این سال هنوز تأیید نشده است.</p>
     <label><input type="checkbox" v-model="data.checked" :disabled="!officialCalendarKnown(data.start.slice(0,7).replace('/','-'))">تقویم و روزهای تعطیل را تأیید می‌کنم.</label>
    </template>
   </div>
   <template v-if="editing">
    <button v-if="!standalone" type="button" class="back" @click="advanced=!advanced">{{advanced?'بازگشت به نمای برنامه و پیشرفت':'محاسبه تفصیلی ظرفیت و فرمول‌ها'}}</button>
    <template v-if="standalone||!advanced">

     <SabaTargetCalendarBoard v-if="standalone&&!settingsMode" v-show="planView==='assign'" :key="'board-'+scope" :shop="String(shop)" :month="month" :allowed-shops="allowedShops" :status-snapshot="statusSnapshot||publicSnapshot" :visible="planView==='assign'" @loaded="onBoardLoaded" @dirty="boardDirty=$event"/>
     <SabaOrderPlan v-if="!standalone||settingsMode||planView==='actual'" :key="scope" :data="data" :catalog="catalog" :shop="String(shop)" :public-snapshot="publicSnapshot" :status-snapshot="statusSnapshot||publicSnapshot" :status-board="statusBoard" :allowed-shops="allowedShops" :read-only="readOnly" :settings-mode="settingsMode" :target-assignments="targetAssignments" :target-assignment-revision="targetAssignmentRevision" @saved="onPlanSaved"/>
    </template>
    <template v-else>
    <p>کارگاه {{fa(shop)}} · {{fa(month)}} · {{fa(data.days.length)}} روز کار</p>
    <SabaSearchCombobox v-if="step===1" :id="productPickerId" :query="productQuery" :options="productOptions.map(g=>({code:String(g.code),name:g.name,unit:g.basis}))" label="افزودن مدل تولیدی" placeholder="نام، کد یا مدل کالا" @query="productQuery=$event" @select="g=>{add(g.code);productQuery=''}" @clear="productQuery=''"/>
    <p v-if="step===1&&!options.length">فهرست کارگاه در دسترس نیست. دسترسی و اتصال را بررسی کنید.</p>
    <label v-if="step>=1&&step<5&&job">مدل در حال ویرایش<select v-model="selected"><option v-for="(item,k) in data.jobs" :value="k">{{item.code}} · {{item.name}} · {{item.unit}}</option></select></label>
    <div v-if="step===1&&job">
     <SabaFields :row="job" :fields="[numeric('target','هدف ماه به '+job.unit),['due','موعد شمسی همین ماه','date']]" @input="editTarget"/>
     <button class="back" @click="removeModel">حذف مدل از برنامه</button>
    </div>
    <div v-if="step===3||step===2">
     <label>رمز فایل ورودی<input type="password" autocomplete="off" v-model="pass"></label>
     <label>{{step===2?'خواندن روزهای نهایی از دفتر رمزدار':'خواندن فایل برش همین مدل'}}<input type="file" accept=".saba" :disabled="!job||pass.length<12" @change="importFile($event,step===2?'daily':'cut')"></label>
    </div>
    <div v-if="step===2&&job">
     <p>میانگین سالم روز مشابه {{fa(sample.mean)}} {{job.unit}} · {{fa(sample.count)}} روز · {{fa(sample.from)}} تا {{fa(sample.to)}}</p>
     <SabaFields :row="data" :fields="[numeric('minutes','دقایق مفید روز پس از استراحت و توقف غیربرقی'),numeric('power','دقیقهٔ روزانه از دست رفته به علت برق')]"/>
     <p>زمان قطعی برق را فقط اینجا وارد کنید. بدون قطعی: صفر.</p>
     <SabaFields :row="job" :fields="[numeric('estimate','تولید سالم روز معمول بدون قطعی برق (اگر نمونه ندارید)'),numeric('present','نفر حاضر'),numeric('active','چرخ سالم فعال')]"/>
    </div>
    <div v-if="step===3&&job">
     <template v-if="job.unit==='ست'">
      <SabaFields :row="job" :fields="[numeric('packSize','تعداد ست در بستهٔ فروش')]"/>
      <article v-for="(a,i) in job.parts"><SabaFields :row="a" :fields="[['name','جزء ست'],numeric('perSet','نیاز هر ست'),numeric('good','جزء سالم قابل تأمین در روز')]"/><button @click="job.parts.splice(i,1)">حذف جزء</button></article>
      <button @click="job.parts.push({})">افزودن جزء ست</button>
     </template>
     <h3>مواد و تأمین</h3>
     <SabaFields :row="job" :fields="[['material','وضعیت مواد',['کافی','محدود']],numeric('cap','سقف تولید سالم با مواد موجود')]"/>
     <article v-for="(m,i) in job.materials"><SabaFields :row="m" :fields="[['name','ماده'],['unit','واحد'],numeric('total','نیاز کل با پرت'),numeric('free','مقدار آزاد')]"/><button @click="job.materials.splice(i,1)">حذف ماده</button></article>
     <button @click="job.materials.push({})">افزودن ماده</button>
     <h3>فرمول برش</h3>
     <p>هر ردیف یک چینش مستقل است. با تغییر هدف، ضایعات را بازبینی کنید. ضایعات کل را به قطعه وارد کنید. زمان برش باید یک بار در مسیر گام بعد منظور شود.</p>
     <div @input="job.cutsOK=false">
      <SabaFields :row="job" :fields="[['cutSource','منبع برش',['کارگاه','فرمول پایه']]]"/>
      <article v-for="(c,i) in job.cutRows">
       <SabaFields :row="c" :fields="[['name','قطعه'],numeric('each','تعداد در هر محصول'),numeric('layout','قطعه در یک لایه'),numeric('layers','تعداد لایه'),numeric('waste','ضایعات کل به قطعه'),numeric('minutes','دقیقه هر نوبت'),numeric('width','عرض اختیاری (سانتی‌متر)'),numeric('length','طول اختیاری (سانتی‌متر)')]"/>
       <p v-if="profile">{{profile.describeCut(cutRows(job)[i])}}</p>
       <button @click="job.cutRows.splice(i,1);job.cutsOK=false">حذف قطعه</button>
      </article>
      <button @click="job.cutRows.push({});job.cutsOK=false">افزودن قطعه</button>
     </div>
     <label><input type="checkbox" v-model="job.cutsOK">فرمول و زمان برش با مسیر تطبیق داده شد.</label>
    </div>
    <div v-if="step===4&&job">
     <SabaFields :row="job" :fields="[numeric('batch','تعداد محصول در دستهٔ تحویل بین مراحل')]"/>
     <p>دستهٔ کار مستقل از بستهٔ فروش است. شناسهٔ گروه را بدون نام افراد بنویسید. برای منبع مشترک همان شناسه را تکرار کنید. نرخ سالم در روز مبنا را فقط وقتی زمان دسته ندارید وارد کنید.</p>
     <label><input type="checkbox" v-model="job.branch" @change="job.routeConfirmed=false">مسیر شاخه‌ای با اجزای تأییدشده</label>
     <div @input="job.routeConfirmed=false">
      <article v-for="(s,i) in job.flow">
       <b>ایستگاه {{fa(i+1)}}</b>
       <SabaFields :row="s" :fields="[['name','عملیات',stages],['before','شمارهٔ پیش‌نیاز، صفر برای آغاز'],numeric('people','نفر فعال'),['team','شناسهٔ گروه نفرات'],numeric('machines','چرخ فعال، کار دستی صفر'),['machine','شناسهٔ گروه چرخ'],numeric('time','دقیقهٔ پردازش یک دسته'),numeric('rate','سالم معمول در روز')]"/>
       <button @click="job.flow.splice(i,1);job.routeConfirmed=false">حذف ایستگاه</button>
      </article>
      <button @click="job.flow.push({});job.routeConfirmed=false">افزودن ایستگاه</button>
     </div>
     <label><input type="checkbox" v-model="job.routeConfirmed">ترتیب، مهارت گروه‌ها، اشتراک منابع و زمان‌ها را تأیید می‌کنم.</label>
     <p v-if="flow.reason">{{flow.reason}}</p>
     <p v-else>متوالی {{fa(flow.serial)}} دقیقه · {{flow.shared?'منابع مشترک، اجرای متوالی':'با هم‌پوشانی'}} {{fa(flow.total)}} دقیقه · گلوگاه {{flow.bottleneck}}</p>
    </div>
    <div class="buttons">
     <button v-if="step" class="back" @click="go(step-1)">قبلی</button>
     <button v-if="step<5" @click="go(step+1)">بعدی</button>
     <button v-else @click="printPlan">چاپ برنامهٔ ماهانه</button>
    </div>
    </template>
    <p v-if="!readOnly" role="status">{{saving}}</p>
    <details v-if="!standalone"><summary>نگهداری و بازگشایی برنامه</summary>
     <label>رمز فایل خروجی<input type="password" v-model="pass" maxlength="256" autocomplete="off"></label>
     <button @click="download">دریافت فایل رمزدار ماه</button>
     <button v-if="autoMode" @click="erase">حذف پیش‌نویس مرورگر</button>
     <button v-if="!standalone" class="back" @click="restart">بستن برنامه و انتخاب ماه دیگر</button>
    </details>
   </template>
  </fieldset>
 </div>
 <section v-if="!standalone&&advanced&&step===5" class="paper">
  <h2>برنامهٔ تولید کارگاه {{fa(shop)}} · {{fa(month)}}</h2>
  <p>{{fa(data.days.length)}} روز تخصیص · {{fa(data.minutes)}} دقیقه در روز · اتلاف برق {{fa(data.power)}} دقیقه · خالص {{fa(report.net)}} دقیقه</p>
  <p>مدل‌ها به ترتیب موعد و با یک مدل در هر روز برنامه‌ریزی می‌شوند. سقف ماه هر مدل مستقل است. دسته‌ها کامل و هر روز از ابتدا شروع می‌شوند. تأمین مواد و زمان برش طبق تأیید سرپرست است. این گزارش تعهد تحویل نیست.</p>
  <article v-for="r in report.result">
   <h3>{{r.j.name}} · {{r.j.code}} · {{r.j.unit}}</h3>
   <p>هدف {{fa(r.j.target)}} · موعد {{fa(r.j.due)}} · قابل عرضه تا موعد {{fa(r.delivered)}} · کسری {{fa(r.shortage)}}</p>
   <strong v-if="r.reason">داده کافی نیست · {{r.reason}}</strong>
   <p>ظرفیت روز {{fa(r.daily)}} · سقف ماه {{fa(r.month)}} · {{r.sample.count?'میانگین روز مشابه':'برآورد سرپرست'}} {{fa(r.sample.mean??r.j.estimate)}} · {{fa(r.sample.count)}} روز نمونه {{fa(r.sample.from)}} تا {{fa(r.sample.to)}}</p>
   <p>نفر حاضر {{fa(r.j.present)}} · چرخ فعال {{fa(r.j.active)}} · گلوگاه {{r.flow.bottleneck||'ثبت نشده'}} · اندازه دسته {{fa(r.j.batch)}}</p>
   <p>متوالی {{fa(r.flow.serial)}} دقیقه · {{r.flow.shared?'اجرای متوالی با منابع مشترک':'با هم‌پوشانی'}} {{fa(r.flow.total)}} دقیقه · نخستین دسته {{fa(r.flow.first)}} · فاصلهٔ دسته‌ها {{fa(r.flow.shared?r.flow.first:r.flow.cycle)}} دقیقه</p>
   <p v-if="r.flow.ready">زمان آماده‌شدن دسته‌ها از شروع پیوسته، به دقیقه (تا ۱۲ دسته) · {{Array.from({length:Math.min(12,r.flow.batches)},(_,i)=>fa(r.flow.ready(i+1))).join('، ')}}</p>
   <p v-for="(a,i) in r.j.flow">{{fa(i+1)}} · {{a.name}} · پیش‌نیاز {{fa(a.before)}} · {{fa(r.flow.times?.[i])}} دقیقه برای هر دسته · {{fa(a.people)}} نفر {{a.team}} · {{fa(a.machines)}} چرخ {{a.machine}}</p>
   <p v-if="r.j.unit==='ست'">سقف ست روزانه از اجزا {{fa(r.kit)}} · بستهٔ فروش {{fa(r.j.packSize)}} ست · بستهٔ کامل تا موعد {{fa(r.delivered==null?null:Math.floor(r.delivered/r.j.packSize))}}</p>
   <p v-for="p in r.j.parts">{{p.name}} · نیاز هر ست {{fa(p.perSet)}} · قابل تأمین در روز {{fa(p.good)}}</p>
   <p>وضعیت مواد · {{r.j.material||'ثبت نشده'}} · منبع برش {{r.j.cutSource||'ثبت نشده'}}</p>
   <p v-for="m in r.j.materials">{{m.name}} · نیاز {{fa(m.total)}} {{m.unit}} · آزاد {{fa(m.free)}} · کسری {{fa(count(m.total)&&count(m.free)?Math.max(0,m.total-m.free):null)}}</p>
   <p v-for="c in r.j.cuts">{{c.name}} · هر واحد {{fa(c.each)}} · چینش {{fa(c.layout)}} × {{fa(c.layers)}} لایه · ضایعات {{fa(c.waste)}} · کل {{fa(c.required)}} قطعه · {{fa(c.passes)}} نوبت · {{fa(c.minutes)}} دقیقه</p>
   <p v-for="l in r.j.logs.filter(a=>count(a.handoff))">{{fa(l.date)}} · {{l.stage}} · تحویل بین مراحل {{fa(l.handoff)}} {{l.handoffUnit}} · بدون جمع با محصول نهایی</p>
  </article>
  <h3>تقویم روزانه</h3>
  <div class="days"><p v-for="d in report.dates">{{fa(d)}} · {{calendarLine(d)}}</p></div>
 </section>
</section>
</template>
<style scoped>
.monthly{background:white;border:1px solid #c8dddc;border-radius:15px;padding:clamp(10px,3vw,22px);overflow-wrap:anywhere}
progress{display:block;width:100%;accent-color:#145e57;margin:12px 0}
fieldset{border:0;min-width:0;margin:0;padding:0}
label{display:block;margin:9px 0}
button{margin:4px;max-width:100%}.back{background:#e0f0ed;color:#124b46}
input,select{box-sizing:border-box;min-width:0;max-width:100%;font-size:16px!important}
input:not([type=checkbox]),select{display:block;width:100%}
.grid,.days{display:grid;gap:7px;grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr))}
.days>*{padding:7px;background:#eaf5f2;border-radius:8px;margin:0}
article{padding:12px;border:1px solid #cee2dc;border-radius:12px;margin-block:12px}
.buttons{display:flex;justify-content:space-between;gap:8px;margin-top:12px}.buttons button{flex:1}
summary{cursor:pointer;color:#155a52;padding:8px;font-weight:bold}
@media print{.controls{display:none!important}.monthly{padding:0;border:0}.days{grid-template-columns:repeat(4,1fr)}p,h3{break-inside:avoid}h3{break-after:avoid}.paper p{font-size:10pt;margin:3px}}
.standalone-selectors{background:#edf6f3;border:1px solid #d5e7e2;border-radius:15px;padding:12px;align-items:end;grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:14px}.standalone-selectors label{font-weight:700;color:#25564f;margin:0}.standalone-selectors .buttons{margin:0}.standalone-selectors input,.standalone-selectors select{border:1px solid #bdd6ce;border-radius:9px;padding:8px;min-height:44px;background:white}.standalone-selectors button{min-height:44px;margin:0;border-radius:9px}@media(max-width:600px){.standalone-selectors{grid-template-columns:1fr 1fr;padding:8px}.standalone-selectors .buttons{grid-column:1/-1}}

.standalone-selectors label,.standalone-selectors input,.standalone-selectors select{min-width:0;box-sizing:border-box}.standalone-selectors input[dir=ltr]{text-align:center;direction:ltr;unicode-bidi:isolate}.standalone-selectors small{font-size:.72rem;color:#90651c;font-weight:500;overflow-wrap:anywhere}@media(max-width:600px){.standalone-selectors{grid-template-columns:repeat(2,minmax(0,1fr))}}
.calendar-mode{display:flex;gap:6px;padding:6px;background:#e8f3f0;border-radius:12px;width:fit-content;max-width:100%;margin-bottom:10px}.calendar-mode button{min-height:44px;margin:0;padding:7px 16px;border:0;border-radius:9px;background:transparent;color:#225c57;font-weight:700;font:inherit}.calendar-mode button.active{background:#176e64;color:#fff;box-shadow:0 2px 6px #235b4c30}
.standalone-selectors{background:#fff;border:1px solid #d6e5e3;border-radius:12px;padding:10px;align-items:end;gap:8px;margin-bottom:10px}.standalone-selectors label{min-width:0}.standalone-selectors input,.standalone-selectors select{width:100%;min-height:44px;box-sizing:border-box;font:inherit}.standalone-selectors .buttons{display:flex;flex-wrap:wrap;gap:5px}.standalone-selectors .buttons button{flex:1;min-height:44px;margin:0}.calendar-mode{width:100%;box-sizing:border-box}.calendar-mode button{flex:1;min-width:0;padding:7px 4px}@media(max-width:600px){.standalone-selectors{grid-template-columns:repeat(2,minmax(0,1fr));padding:8px}.standalone-selectors .buttons{grid-column:1/-1}.standalone-selectors input,.standalone-selectors select{font-size:16px}.standalone-selectors label{font-size:.8rem}}
</style>
