<script setup>
import {ref,computed} from 'vue'
import SabaDay from './SabaDay.vue'
import {migrateDays,withDays,sku} from '../shared/saba-day.mjs'
import SabaFields from './SabaFields.vue'
import {surveyPlan,weekDates,monthDates,duration,tehranToday,solar} from '../shared/saba-survey.mjs'
import {saveLocal,openLocal} from '../shared/saba-local.mjs'
const pages=['تقویم و منابع','مدل و ظرفیت','فرم روزانه و شیفت','برآورد و پیشنهاد']
const resource=[['id','کد یکتای نفر یا ماشین'],['type','نوع',['نفر','ماشین']],['status','وضعیت',['فعال','رزرو','خارج از کار']],['skill','مهارت یا نوع ماشین'],['mobility','محل فعالیت',['کارگاه ۱','کارگاه ۲','مشترک / جابه‌جا']],['start','آغاز کار','time'],['end','پایان کار','time'],['rest','استراحت روزانه (دقیقه)','n'],['absence','غیبت یا سرویس (دقیقه)','n']]
const model=[['shop','کارگاه',['1','2']],['code','کد کالا'],['name','نام مدل'],['variant','سایز / رنگ / تنوع'],['unit','واحد نهایی',['عدد','ست']],['estimate','هر روز چند واحد سالم؟ (برآورد سرپرست)','n'],['source','منبع برآورد',['سرپرست','ثبت روزهای مشابه','آزمون تولید','سایر']],['material','مواد و قطعات',['کافی','محدود']],['materialName','ماده یا قطعهٔ محدود'],['wip','تعداد نیمه‌ساخته','n'],['wipStage','مرحلهٔ نیمه‌ساخته (اختیاری)'],['cap','سقف سالم روزانه با مواد و نیمه‌ساختهٔ محدود','n']]
const stepFields=[['name','مرحله'],['people','کد نفرات حاضر'],['machines','کد ماشین سالم یا دستی'],['time','دقیقه رزرو برای هر منبع','n'],['other','توقف غیربرقی پیش‌بینی‌شده','n'],['base','دقیقه مفید مبنا','n'],['rate','معادل واحد نهایی سالم در زمان مبنا','n'],['power','توقف مؤثر برق در سناریوی روزانه (دقیقه)','n']]
const actualFields=[['date','تاریخ شمسی تولید','date'],['good','سالم نهایی روز','n'],['waste','ضایعات','n'],['rework','دوباره‌کاری','n'],['source','منبع ثبت',['شمارش نهایی','کنترل کیفیت','دفتر شیفت','سایر']],['comparable','روز کامل با همین ترکیب و بدون توقف برق','check']]
const logFields=[['date','تاریخ شمسی شیفت / توقف','date'],['shift','نوبت',['صبح','عصر','شب','۱','۲','۳']],['stage','مرحله',['آماده‌سازی مواد','برش','دوخت','زیگزاگ','نواردوزی','اتو','رول‌کردن','کنترل کیفیت','بسته‌بندی','سایر']],['staff','کد نفرات حاضر و دستگاه'],['minutes','دقیقه کار','n'],['good','سالم مرحله','n'],['waste','ضایعات مرحله','n'],['rework','دوباره‌کاری','n'],['cause','عامل',['بدون توقف','برق','تعمیر و نگهداری','تعویض مدل','انتظار مواد','تهویه و دما','سایر']],['stop','توقف واقعی کار (دقیقه)','n'],['temperature','دما در صورت اثر (اختیاری)','n'],['note','توضیح اختیاری']]
const outage=[['kind','نوع قطع',['برنامه‌ای','ناگهانی']],['impact','دامنه',['کامل','جزئی']],['off','ساعت قطع','time'],['on','ساعت وصل','time']]
const blank=()=>({shop:'',name:'',unit:'',parts:[],days:[],steps:[],actual:[],logs:[]})
const form=ref({version:1,start:tehranToday(),daily:{},jobs:[blank()],resources:[]})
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
  if(n<0)n=form.value.jobs.push(blank())-1
  form.value.jobs[n].shop=shop
 }
 index.value=n
 page.value=1
}
const linked=computed(()=>Object.values(form.value.daily).some(d=>d.shop===job.value.shop&&d.rows.some(r=>r.key===sku(job.value))))
const fa=n=>n==null?'نیازمند داده':n.toLocaleString('fa-IR')
const date=d=>d.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
function resetCalendar(){
 if(!solar(form.value.start))return
 for(const j of form.value.jobs){j.days=j.days.filter(d=>calendar.value.includes(d));j.calendarOK=false}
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
  form.value=data
  locked.value=!!data.final
  page.value=locked.value?3:2
  secret.value=''
  notice.value='باز شد · '+date(data.saved)
 }catch{notice.value='فایل یا رمز معتبر نیست.'}
}
</script>
<template>
 <details class="survey panel" dir="rtl" id="saba-survey" open>
  <summary>پرسشنامهٔ کارگاه خیاطی و برآورد تولید</summary>
  <p>فقط روی این دستگاه · ذخیرهٔ سروری ندارد. قبل از خروج فایل رمزدار بگیرید.</p>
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
    <button @click="form.jobs.push({...blank(),shop:job.shop});index=form.jobs.length-1;page=1">افزودن مدل یا کارگاه</button>
    <button v-if="form.jobs.length>1&&!linked" @click="del(form.jobs,index);index=0">حذف مدل</button>
   </div>
   <div v-show="page===1" class="sheet">
    <h3>۲. ظرفیت روزانهٔ مدل</h3>
    <p v-if="linked">این مدل سابقهٔ روزانه دارد. شناسه، کارگاه، نام و واحد ثابت‌اند. برای مدل متفاوت یک ردیف تازه بسازید.</p>
    <fieldset :disabled="linked"><SabaFields :row="job" :fields="model.slice(0,5)"/></fieldset>
    <button @click="page=2">بازگشت به فرم روزانه</button>
    <SabaFields :row="job" :fields="model.slice(5)"/>
    <template v-if="job.unit==='ست'">
     <p>اجزای سالم قابل تأمین هر روز را وارد کنید. سقف ست از کمترین نسبت به دست می‌آید.</p>
     <article v-for="(p,i) in job.parts"><SabaFields :row="p" :fields="[['name','جزء ست'],['perSet','نیاز هر ست','n'],['good','جزء سالم روزانه','n']]"/><button @click="del(job.parts,i)">حذف جزء</button></article>
     <button @click="job.parts.push({})">افزودن جزء ست</button>
    </template>
    <h4>تقویم کاری این مدل</h4>
    <button @click="job.days=[...calendar];job.calendarOK=false">انتخاب همهٔ روزها</button>
    <button @click="job.days=[];job.calendarOK=false">پاک کردن انتخاب</button>
    <div class="dates">
     <label v-for="d in calendar" :key="d"><input type="checkbox" :value="d" v-model="job.days" @change="job.calendarOK=false">{{date(d)}} · {{job.days.includes(d)?'کاری':'تعطیل / بدون تخصیص'}}</label>
    </div>
    <label><input type="checkbox" v-model="job.calendarOK"> روزهای کاری، تعطیلی و غیبت این مدل را بررسی کردم.</label>
    <h4>مسیر کار به ترتیب اجرا</h4>
    <p>کدهای همزمان را با ویرگول جدا کنید. زمان هر مرحله برای همهٔ افراد و ماشین‌های آن رزرو می‌شود. نرخ تیم را برای همین ترکیب و به واحد سالم نهایی پس از افت کیفیت وارد کنید. استراحت و غیبت را دوباره از زمان رزرو کم نکنید.</p>
    <button v-if="!job.steps.length" @click="job.steps=['آماده‌سازی مواد','برش','دوخت','کنترل کیفیت','بسته‌بندی'].map(name=>({name}))">شروع با پنج مرحلهٔ خیاطی</button>
    <article v-for="(s,i) in job.steps" :key="i">
     <b>مرحله {{fa(i+1)}}</b><SabaFields :row="s" :fields="stepFields"/>
     <button v-if="i" @click="job.steps.splice(i-1,0,...job.steps.splice(i,1));job.routeOK=false">انتقال به بالا</button>
     <button @click="del(job.steps,i);job.routeOK=false">حذف مرحله</button>
    </article>
    <button @click="job.steps.push({});job.routeOK=false">افزودن مرحله</button>
    <label><input type="checkbox" v-model="job.routeOK"> ترتیب، پوشش مراحل و زمان‌های غیرهمپوشان درست است.</label>
   </div>
   <SabaDay v-show="page===2" :form="form" :locked="locked" :log-fields="logFields" :actual-fields="actualFields" :outage="outage" @store="localFile" @setup="setupShop"/>
  </fieldset>
  <div v-show="page===3" class="sheet">
   <h3>۴. توان تقریبی در ترکیب فعلی</h3>
   <p v-if="result.reason" role="status">نیازمند داده · {{result.reason}}</p>
   <template v-else>
    <p>برای هر مدل، کمینهٔ سقف مراحل، مواد، اجزای ست و میانگین سالم روزهای مشابه محاسبه می‌شود. بدون نمونه، فرض سرپرست جای میانگین را می‌گیرد. ظرفیت مدل‌ها را با هم جمع نکنید. برنامه بر پایهٔ تکرار همین روز و بدون همپوشانی درون شیفت است.</p>
    <article v-for="(r,i) in result.rows" :key="i">
     <h3>{{r.name}} · {{form.jobs[i].code}} {{form.jobs[i].variant}} · {{r.unit}}</h3>
     <p>گلوگاه {{r.bottleneck}} · سقف فنی روز {{fa(r.physical)}}</p>
     <p v-if="r.count">{{fa(r.count)}} روز مشابه · دامنهٔ مشاهده‌شده {{fa(r.range[0])}} تا {{fa(r.range[1])}} · {{r.count<3?'نمونهٔ محدود':'دامنهٔ نمونه، بدون تضمین تکرار'}}</p>
     <p v-else>اطمینان پایین · فقط برآورد سرپرست</p>
     <p v-if="r.count">برآورد سرپرست {{fa(Number.isInteger(form.jobs[i].estimate)?form.jobs[i].estimate:null)}} · میانگین نمونه {{fa(r.mean)}}</p>
     <p>منبع {{form.jobs[i].source||'نیازمند داده'}} · هفته {{fa(r.week)}} و ماه {{fa(r.days)}} روز کاری</p>
     <div v-for="[title,n] in [['بدون قطعی',r.normal],['با توقف مؤثر برق',r.withPower]]">
      <b>{{title}}</b>
      <p v-if="n">روز {{fa(n.daily)}} · هفته {{fa(n.weekly)}} · ماه {{fa(n.monthly)}}</p>
      <p v-else>نیازمند داده · زمان توقف مؤثر هر مرحله را کامل کنید.</p>
     </div>
     <div class="dates"><span v-for="d in week">{{date(d)}} · {{form.jobs[i].days.includes(d)?'کاری · '+fa(r.normal.daily):'تعطیل / بدون تخصیص'}}</span></div>
     <p v-for="x in r.factors">{{x}}</p>
     <p v-for="x in r.losses">{{x}}</p>
     <h4>پیشنهاد کارگاه</h4><ul><li v-for="tip in r.tips">{{tip}}</li></ul>
    </article>
   </template>
  </div>
  <div class="tools">
   <button v-if="page!==2&&page" @click="page--">قبلی</button>
   <button v-if="page<3&&page!==2" @click="page++">ادامه ← {{pages[page+1]}}</button>
   <button @click="print">چاپ فرم و گزارش</button>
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
  <div class="print-only">
   <h3>منابع · شروع هفته {{form.start}}</h3>
   <p v-for="r in form.resources">{{r.id}} · {{r.type}} · {{r.skill}} · {{r.status}} · {{r.mobility}} · {{r.start}} تا {{r.end}} · استراحت {{r.rest}} · غیبت {{r.absence}}</p>
   <div v-for="d in form.daily">
    <h4>کارگاه {{d.shop}} · {{d.date}} · {{d.final?'نهایی':'پیش‌نویس'}} {{d.holiday?'تعطیل':''}}</h4>
    <p v-for="a in d.rows">{{d.date}} · {{a.name}} {{a.variant}} · سالم {{a.good}} {{a.unit}} · ضایعات {{a.waste}} · دوباره‌کاری {{a.rework}} · {{a.source}}</p>
    <p v-for="l in d.logs">{{d.date}} · {{d.rows.find(a=>a.key===l.key)?.name}} · {{l.shift}} · {{l.stage}} · {{l.cause}} {{l.kind}} {{l.impact}} · {{l.off}} تا {{l.on}} · توقف {{l.stop}} · {{l.note}} · نفر {{l.staff}} · زمان {{l.minutes}} · سالم {{l.good}} · ضایعات {{l.waste}} · دوباره‌کاری {{l.rework}}</p>
   </div>
   <div v-for="j in form.jobs">
    <h3>{{j.shop}} · {{j.name}} {{j.variant}} · {{j.unit}}</h3>
    <p>کد {{j.code}} · برآورد سرپرست {{j.estimate}} · مواد {{j.material}} {{j.materialName}} · نیمه‌ساخته {{j.wip}} · سقف {{j.cap}}</p>
    <p>روزهای کاری {{j.days.map(date).join('، ')}}</p>
    <p v-for="p in j.parts">{{p.name}} · نیاز {{p.perSet}} · سالم {{p.good}}</p>
    <p v-for="s in j.steps">{{s.name}} · نفر {{s.people}} · ماشین {{s.machines}} · مبنا {{s.rate}} در {{s.base}} دقیقه · رزرو {{s.time}} · توقف غیربرقی {{s.other}} · برق {{s.power}}</p>
   </div>
  </div>
 </details>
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
.print-only{display:none}
@media print{
 :global(.cap:has(.survey[open]) > *:not(.survey)){display:none!important}
 .survey .tools,.survey button,.survey .storage,.survey fieldset{display:none!important}
 .survey .sheet,.print-only{display:block!important}
 .survey article{break-inside:avoid}
}
</style>
