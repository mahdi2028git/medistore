<script setup>
import SabaMonthly from './SabaMonthly.vue'
const props=defineProps(['draftAccount'])
const monthly=ref(false)
import {patientWear} from '../shared/saba-pack.mjs'
import SabaExcel from './SabaExcel.vue'
import SabaProductionReport from './SabaProductionReport.vue'
import {ref,computed,onMounted} from 'vue'
import SabaDay from './SabaDay.vue'
import {migrateDays,withDays,sku} from '../shared/saba-day.mjs'
import SabaFields from './SabaFields.vue'
import {surveyPlan,weekDates,monthDates,duration,tehranToday,solar,isSabaHoliday} from '../shared/saba-survey.mjs'
import {saveLocal,openLocal} from '../shared/saba-local.mjs'
const catalog=ref([]),error=ref(''),initial=ref(null),shop=ref(''),revision=ref(0)
onMounted(async()=>{
 monthly.value=new URLSearchParams(location.search).get('monthly')==='1'
 try{
  const data=await $fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})
  catalog.value=data.rows.filter(g=>[1,2].includes(g.shop))
  if(!catalog.value.length)throw Error()
 }catch{error.value='فهرست تولیدی دریافت نشد. چاپ و ورود اکسل در دسترس نیست.'}
})
function apply(data,first){
 index.value=0
 form.value=data
 initial.value=first||null
 shop.value=first?.shop||''
 revision.value++
 page.value=2
}
const pages=['تقویم و منابع','مدل و ظرفیت','فرم روزانه و شیفت','برآورد و پیشنهاد']
const resource=[['id','کد یکتای نفر یا ماشین'],['type','نوع',['نفر','ماشین']],['status','وضعیت',['فعال','رزرو','خارج از کار']],['skill','مهارت یا نوع ماشین'],['mobility','محل فعالیت',['کارگاه ۱','کارگاه ۲','مشترک / جابه‌جا']],['start','آغاز کار','time'],['end','پایان کار','time'],['rest','استراحت روزانه (دقیقه)','n'],['absence','غیبت یا سرویس (دقیقه)','n']]
const model=[['shop','کارگاه',['1','2']],['code','کد کالا'],['name','نام مدل'],['variant','سایز / رنگ / تنوع'],['unit','واحد نهایی',['عدد','ست']],['estimate','هر روز چند واحد سالم؟ (برآورد سرپرست)','n'],['source','منبع برآورد',['سرپرست','ثبت روزهای مشابه','آزمون تولید','سایر']],['material','مواد و قطعات',['کافی','محدود']],['materialName','ماده یا قطعهٔ محدود'],['cap','سقف سالم روزانه با مواد محدود','n']]
const sewingFields=[
 ['equipment','نوع کار یا دستگاه',['راسته','زیگزال / سردوز','زیگزاگ','نواردوزی','کش‌دوزی','اتو','بسته‌بندی','دستی','سایر']],
 ['passes','تعداد پاس در هر بار انجام کار','n'],['repeats','دفعات انجام این کار برای یک محصول یا ست','n'],
 ['layers','تعداد لایهٔ پارچه','n'],['skilled','نفر ماهر حاضر','n'],['working','چرخ سالم فعال','n'],['standby','چرخ سالم جایگزین','n'],
 ['thick','ضخامت متفاوت','check'],['tape','نوار متفاوت','check'],['elastic','کش متفاوت','check'],['specialSize','سایز خاص','check']
]
const stepFields=[['name','مرحله'],['people','کد نفرات حاضر'],['machines','کد ماشین سالم یا دستی'],['time','دقیقه اختصاص‌یافته به هر نفر یا چرخ','n'],['other','کل توقف غیربرقی اضافه (دقیقه)','n'],['base','دقیقه مفید مبنا','n'],['rate','چند محصول کامل سالم در این زمان؟','n'],['power','دقایق اضافی اتلاف برق خارج از نرخ مبنا','n']]
const actualFields=[['date','تاریخ شمسی تولید','date'],['good','سالم نهایی روز','n'],['waste','ضایعات','n'],['rework','دوباره‌کاری','n'],['source','منبع ثبت',['شمارش نهایی','کنترل کیفیت','دفتر شیفت','سایر']],['comparable','روز کامل با همین ترکیب و بدون توقف برق','check']]
const logFields=[['date','تاریخ شمسی شیفت / توقف','date'],['shift','نوبت',['صبح','عصر','شب','۱','۲','۳']],['stage','مرحله',['آماده‌سازی مواد','برش','دوخت','راسته','زیگزاگ','زیگزال / سردوز','نواردوزی','کش‌دوزی','دوخت و دکمه‌زنی','اتو','رول‌کردن','کنترل کیفیت','بسته‌بندی','سایر']],['staff','کد نفرات حاضر و دستگاه'],['minutes','دقیقه کار','n'],['good','سالم مرحله','n'],['waste','ضایعات مرحله','n'],['rework','دوباره‌کاری','n'],['cause','عامل',['بدون توقف','تعمیر و نگهداری','تعویض مدل','تعویض نخ','تعویض ماسوره','تعویض سوزن','پارگی نخ','تنظیم چرخ','خرابی چرخ','انتظار برش','انتظار کنترل کیفیت','انتظار مواد','تهویه و دما','سایر']],['stop','توقف غیربرقی (دقیقه)','n'],['powerLost','دقایق واقعی کار ازدست‌رفته بر اثر برق','n'],['temperature','دما در صورت اثر (اختیاری)','n'],['note','توضیح اختیاری']]
const blank=(start=tehranToday())=>({shop:'',name:'',unit:'',parts:[],days:monthDates(start).filter(d=>!isSabaHoliday(d)),steps:[],actual:[],logs:[]})
const form=ref({version:1,start:tehranToday(),daily:{},jobs:[{...blank(),days:[]}],resources:[]})
const page=ref(2),index=ref(0),secret=ref(''),notice=ref(''),locked=ref(false)
const job=computed(()=>form.value.jobs[index.value])
const week=computed(()=>weekDates(form.value.start))
const calendar=computed(()=>[...new Set([...monthDates(form.value.start),...week.value])])
const snapshot=computed(()=>withDays(form.value))
const result=computed(()=>surveyPlan(snapshot.value))
const storage=ref(null)
function localFile(){
 storage.value.open=true
 notice.value='وضعیت روز در همین دفتر به‌روز شد. برای نگهداری، رمز را وارد و فایل دفتر را دریافت کنید.'
 storage.value.scrollIntoView({block:'center'})
}
function setupShop(shop){
 let n=form.value.jobs.findIndex(j=>j.shop===shop)
 if(n<0){
  n=form.value.jobs.findIndex(j=>!j.shop&&!j.code&&!j.name)
  if(n<0)n=form.value.jobs.push(blank(form.value.start))-1
  form.value.jobs[n].shop=shop
  form.value.jobs[n].days=monthDates(form.value.start).filter(d=>!isSabaHoliday(d))
 }
 index.value=n
 page.value=1
}
const linked=computed(()=>Object.values(form.value.daily).some(d=>d.shop===job.value.shop&&d.rows.some(r=>r.key===sku(job.value))))
const fa=n=>n==null?'نیازمند داده':n.toLocaleString('fa-IR')
const date=d=>d.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
function resetCalendar(){
 if(!solar(form.value.start))return
 for(const j of form.value.jobs){j.days=calendar.value.filter(d=>!isSabaHoliday(d));j.calendarOK=false}
}
function del(list,i){if(confirm('این ردیف از فرم محلی حذف شود؟'))list.splice(i,1)}
function print(){window.print()}
async function download(final){
 try{
  const file=await saveLocal({...form.value,final,saved:tehranToday()},secret.value)
  if(file.size>2000000)throw Error()
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='saba-'+(final?'final-':'draft-')+tehranToday().replaceAll('/','-')+'.saba'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  secret.value=''
  notice.value='دانلود درخواست شد. فایل و رمز را جداگانه نگه دارید.'
 }catch{notice.value='ذخیره انجام نشد. رمز حداقل ۱۲ نویسه و سقف حجم ۲ مگابایت است.'}
}
async function restore(event){
 const file=event.target.files[0]
 event.target.value=''
 if(!file||!confirm('فرم باز با محتوای فایل محلی جایگزین شود؟'))return
 try{
  const data=await openLocal(file,secret.value)
  if(!data.jobs.length)throw Error()
  migrateDays(data)
  surveyPlan(withDays(data))
  index.value=0
  apply(data)
  locked.value=!!data.final
  page.value=locked.value?3:2
  secret.value=''
  notice.value='باز شد · '+date(data.saved)
 }catch{notice.value='فایل یا رمز معتبر نیست.'}
}
</script>
<template>
 <SabaMonthly v-if="monthly" :snapshot="snapshot" :catalog="catalog" :initial-shop="shop" :account="props.draftAccount" @back="monthly=false"/>
 <button v-if="!monthly" class="monthEntry" @click="monthly=true">دریافت برنامهٔ ماهانه</button>
 <details v-show="!monthly" class="survey panel" dir="rtl" id="saba-survey" open>
  <summary>ثبت روزانه و برآورد تولید</summary>
  <p>فقط روی این دستگاه · ذخیرهٔ سروری ندارد. قبل از خروج فایل رمزدار بگیرید.</p>
  <p v-if="error">{{error}}</p>
  <div class="tools">
   <button v-for="(name,i) in pages" :key="i" :aria-current="page===i?'step':undefined" @click="page=i">{{fa(i+1)}} · {{name}}</button>
  </div>
  <fieldset :disabled="locked">
   <div v-show="page===0" class="sheet">
    <h3>۱. الگوی یک روز کاری تکرارشونده</h3>
    <label>شروع هفته به شمسی · ماه همین تاریخ مبنای گزارش است
     <input v-model="form.start" placeholder="۱۴۰۵/۰۱/۰۱" @change="resetCalendar">
    </label>
    <div v-if="week.length" class="dates"><span v-for="d in week">{{date(d)}}</span></div>
    <p v-if="!week.length">تاریخ معتبر شمسی وارد کنید.</p>
    <p>هر نفر یا ماشین را در مجموع دو کارگاه فقط یک بار ثبت کنید. روزهای حضور متفاوت را در سناریوهای جدا بسنجید. زمان خالی را حدس نمی‌زنیم. اگر توقف ندارید صفر بزنید.</p>
    <article v-for="(r,i) in form.resources" :key="i">
     <SabaFields :row="r" :fields="resource"/>
     <button @click="del(form.resources,i)">حذف منبع</button>
    </article>
    <button @click="form.resources.push({})">افزودن نفر یا ماشین</button>
   </div>
   <div v-show="page===1" class="sheet">
    <label>مدل فعال
     <select v-model="index"><option v-for="(j,i) in form.jobs" :value="i">{{i+1}} · {{j.shop}} · {{j.name}} {{j.variant}}</option></select>
    </label>
    <button @click="form.jobs.push({...blank(form.start),shop:job.shop});index=form.jobs.length-1;page=1">افزودن مدل یا کارگاه</button>
    <button v-if="form.jobs.length>1&&!linked" @click="del(form.jobs,index);index=0">حذف مدل</button>
   </div>
   <div v-show="page===1" class="sheet">
    <h3>۲. ظرفیت روزانهٔ مدل</h3>
    <p v-if="linked">این مدل سابقهٔ روزانه دارد. شناسه، کارگاه، نام و واحد ثابت‌اند. برای مدل متفاوت یک ردیف تازه بسازید.</p>
    <fieldset :disabled="linked"><SabaFields :row="job" :fields="model.slice(0,5)"/></fieldset>
    <button @click="page=2">بازگشت به فرم روزانه</button>
    <SabaFields :row="job" :fields="model.slice(5)"/>
    <template v-if="job.unit==='ست'">
     <SabaFields :row="job" :fields="[['packSize','اندازهٔ تأییدشدهٔ بسته برای این مدل (ست، اختیاری)','n']]"/>
     <p>اندازه برای ردیف‌های روزانهٔ جدید استفاده می‌شود. برای بستهٔ صدتایی فقط در مدل مربوط ۱۰۰ بزنید.</p>
     <p>اجزای سالم قابل تأمین هر روز را وارد کنید. سقف ست از کمترین نسبت به دست می‌آید.</p>
     <article v-for="(p,i) in job.parts"><SabaFields :row="p" :fields="[['name','جزء ست'],['perSet','نیاز هر ست','n'],['good','جزء سالم روزانه','n']]"/><button @click="del(job.parts,i)">حذف جزء</button></article>
     <button @click="job.parts.push({})">افزودن جزء ست</button>
    </template>
    <h4>تقویم کاری این مدل</h4>
    <button @click="job.days=calendar.filter(d=>!isSabaHoliday(d));job.calendarOK=false">انتخاب روزهای کاری</button>
    <button @click="job.days=[];job.calendarOK=false">پاک کردن انتخاب</button>
    <div class="dates">
     <label v-for="d in calendar" :key="d"><input type="checkbox" :disabled="isSabaHoliday(d)" :value="d" v-model="job.days" @change="job.calendarOK=false">{{date(d)}} · {{!isSabaHoliday(d)&&job.days.includes(d)?'کاری':'تعطیل / بدون تخصیص'}}</label>
    </div>
    <label><input type="checkbox" v-model="job.calendarOK"> روزهای کاری، تعطیلی و غیبت این مدل را بررسی کردم.</label>
    <h4>مسیر کار به ترتیب اجرا</h4>
    <p>کدهای همزمان را با ویرگول جدا کنید. زمان هر مرحله برای همهٔ افراد و ماشین‌های آن رزرو می‌شود. نرخ تیم را برای همین ترکیب و به واحد سالم نهایی پس از افت کیفیت وارد کنید. استراحت و غیبت را دوباره از زمان رزرو کم نکنید.</p>
    <button v-if="!job.steps.length" @click="job.steps=['آماده‌سازی مواد','برش','دوخت','کنترل کیفیت','بسته‌بندی'].map(name=>({name}))">شروع با پنج مرحلهٔ خیاطی</button>
    <article v-for="(s,i) in job.steps" :key="i">
     <b>مرحله {{fa(i+1)}}</b><SabaFields :row="s" :fields="stepFields"/>
     <label v-if="patientWear(job)&&catalog.some(g=>patientWear(g)&&String(g.code)===job.code)&&['دوخت','دوخت و دکمه‌زنی'].includes(s.name)">
      <input type="checkbox" :checked="s.name==='دوخت و دکمه‌زنی'" @change="s.name=$event.target.checked?'دوخت و دکمه‌زنی':'دوخت';job.routeOK=false">
      تأیید می‌کنم این مدل لباس راحتی بیمار است · دوخت و دکمه‌زنی در یک ردیف با زمان کل و یک خروجی سالم
     </label>
     <details>
      <summary>جزئیات خیاطی و تفاوت با نمونه · اختیاری</summary>
      <SabaFields :row="s" :fields="sewingFields"/>
      <p>این موارد برای مقایسه در دفتر رمزدار ثبت می‌شوند. نفر یا چرخ جایگزین را به ظرفیت اضافه نکنید. اگر جنس، سایز، تعداد دوخت یا ترکیب تیم تغییر کرده، نمونهٔ قبلی را «روز مشابه» نزنید. نرخ سالم همین ترکیب را اندازه بگیرید.</p>
      <p>تعویض مدل، نخ، ماسوره و سوزن، پارگی نخ، تنظیم، خرابی و انتظار برش، مواد یا کنترل کیفیت را در کل توقف غیربرقی بالا لحاظ کنید. فقط دقایق اضافه‌ای را بنویسید که در نرخ مبنا نیامده‌اند. زمان هم‌زمان دو علت را یک بار بشمارید.</p>
     </details>
     <button v-if="i" @click="job.steps.splice(i-1,0,...job.steps.splice(i,1));job.routeOK=false">انتقال به بالا</button>
     <button @click="del(job.steps,i);job.routeOK=false">حذف مرحله</button>
    </article>
    <button @click="job.steps.push({});job.routeOK=false">افزودن مرحله</button>
    <label><input type="checkbox" v-model="job.routeOK"> ترتیب، پوشش مراحل و زمان‌های غیرهمپوشان درست است.</label>
   </div>
   <SabaDay :key="revision" :initial="initial" :catalog="catalog" @select="shop=$event" @capacity="page=3" v-show="page===2" :form="form" :locked="locked" :log-fields="logFields" :actual-fields="actualFields" @store="localFile" @setup="setupShop"/>
  </fieldset>
  <SabaExcel :form="form" :catalog="catalog" :locked="locked" @apply="apply"/>
  <div v-show="page===3" class="sheet">
   <h3>۴. توان تقریبی در ترکیب فعلی</h3>
   <p v-if="result.reason" role="status">نیازمند داده · {{result.reason}}</p>
   <template v-else>
    <p>برای هر مدل، کمینهٔ سقف مراحل، مواد، اجزای ست و میانگین سالم روزهای مشابه محاسبه می‌شود. بدون نمونه، فرض سرپرست جای میانگین را می‌گیرد. ظرفیت مدل‌ها را با هم جمع نکنید. برنامه بر پایهٔ تکرار همین روز و بدون همپوشانی درون شیفت است.</p>
    <article v-for="(r,i) in result.rows" :key="i">
     <h3>{{r.name}} · {{form.jobs[i].code}} {{form.jobs[i].variant}} · {{r.unit}}</h3>
     <p>گلوگاه {{r.bottleneck}} · سقف فنی روز {{fa(r.physical)}}</p>
     <p v-if="r.count===1">یک نمونه · {{fa(r.mean)}}</p><p v-else-if="r.count">{{fa(r.count)}} روز مشابه · دامنهٔ مشاهده‌شده {{fa(r.range[0])}} تا {{fa(r.range[1])}} · {{r.count<3?'نمونهٔ محدود':'دامنهٔ نمونه، بدون تضمین تکرار'}}</p>
     <p v-else>اطمینان پایین · فقط برآورد سرپرست</p>
     <p v-if="r.count">برآورد سرپرست {{fa(Number.isInteger(form.jobs[i].estimate)?form.jobs[i].estimate:null)}} · میانگین نمونه {{fa(r.mean)}}</p>
     <p>منبع {{form.jobs[i].source||'نیازمند داده'}} · هفته {{fa(r.week)}} و ماه {{fa(r.days)}} روز کاری</p>
     <div v-for="[title,n] in [['بدون قطعی',r.normal],['با توقف مؤثر برق',r.withPower]]">
      <b>{{title}}</b>
      <p v-if="n">روز {{fa(n.daily)}} · هفته {{fa(n.weekly)}} · ماه {{fa(n.monthly)}}</p>
      <p v-else>نیازمند داده · زمان توقف مؤثر هر مرحله را کامل کنید.</p>
     </div>
     <div class="dates"><span v-for="d in week">{{date(d)}} · {{!isSabaHoliday(d)&&form.jobs[i].days.includes(d)?'کاری · '+fa(r.normal.daily):'تعطیل / بدون تخصیص'}}</span></div>
     <p v-for="x in r.factors">{{x}}</p>
     <p v-for="x in r.losses">{{x}}</p>
     <h4>پیشنهاد کارگاه</h4><ul><li v-for="tip in r.tips">{{tip}}</li></ul>
    </article>
   </template>
  </div>
  <div class="tools">
   <button v-if="page!==2&&page" @click="page--">قبلی</button>
   <button v-if="page<3&&page!==2" @click="page++">ادامه ← {{pages[page+1]}}</button>
   <button :disabled="!catalog.length" @click="print">چاپ گزارش تولید</button>
  </div>
  <details ref="storage" class="storage">
   <summary>فایل محلی رمزدار · ذخیره و بازگشایی</summary>
   <p>تفکیک سازمانی حساب مدیر تضمین نشده است. ذخیرهٔ مشترک و خودکار غیرفعال است. رمز را نمی‌توان بازیابی کرد. نسخهٔ چاپی رمز ندارد. فایل شامل هر دو کارگاه است. وضعیت نهایی هر روز مستقل از قفل دفتر است. فایل نهایی فقط در فرم قفل می‌شود و امضای رسمی نیست.</p>
   <label>رمز فایل (حداقل ۱۲ نویسه)<input v-model="secret" type="password" autocomplete="new-password"></label>
   <button v-if="!locked" @click="download(false)">دریافت دفتر قابل ویرایش</button>
   <button :disabled="!!result.reason" @click="download(true)">دریافت نسخهٔ نهایی دفتر</button>
   <label>باز کردن پس از وارد کردن رمز<input type="file" accept=".saba" @change="restore"></label>
   <button v-if="locked" @click="locked=false">ویرایش در نسخهٔ جدید</button>
   <p role="status">{{notice}}</p>
  </details>
 </details>
 <SabaProductionReport v-if="!monthly&&catalog.length" :visible="page===3" :data="snapshot" :catalog="catalog" :shop="shop"/>
</template>
<style scoped>
.survey{overflow-wrap:anywhere;min-width:0}
summary{font-weight:bold;cursor:pointer;padding:10px 0;color:#075a52}
.tools{display:flex;flex-wrap:wrap;gap:6px;margin-block:14px}
.survey button{margin:4px 0;white-space:normal;max-width:100%}
.tools button:not([aria-current]){background:#e3f2ee;color:#144e48}
.survey fieldset{min-width:0;margin:0;padding:0;border:0}
.survey article{background:#f3f8f8;border:1px solid #cddfdd;border-radius:14px;padding:12px;margin:12px 0}
.survey input,.survey select{max-width:100%;min-width:0;box-sizing:border-box}
.survey input[type=checkbox]{min-height:20px;width:20px;accent-color:#087d79}
.dates{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:6px;margin-block:12px}
.dates label,.dates span{display:flex;align-items:center;flex-direction:row;padding:6px;background:#e7f3f0;font-size:13px;border-radius:6px}
@media print{.monthEntry,.survey{display:none!important}:global(.cap:has(.reports) > *:not(.reports)){display:none!important}}
</style>