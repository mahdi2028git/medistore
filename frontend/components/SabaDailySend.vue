<script setup>
import {ref,onMounted} from 'vue'
import {digits,solar,tehranToday} from '../shared/saba-survey.mjs'
import {parseDaily} from '../shared/saba-public-daily.mjs'
const props=defineProps({shop:{type:Number,required:true}})
const emit=defineEmits(['back'])
function back(){
 if(done.value||confirm('از فرم خارج شوید؟ اطلاعات ارسال‌نشده پاک می‌شود.'))emit('back')
}
const empty=()=>({code:'',unit:'',good:'',waste:'',rework:'',packs:'',size:''})
const initial=()=>({date:'',shop:props.shop,shift:'',people:'',machines:'',power:'',other:'',setup:'',rows:[empty()]})
const form=ref(initial()),busy=ref(false),done=ref(false),message=ref('')
const resources=[['people','نفر حاضر'],['machines','چرخ فعال'],['power','توقف واقعی برق (دقیقه)'],['setup','آماده‌سازی و تعویض مدل (دقیقه)'],['other','سایر توقف‌ها (دقیقه)']]
const figures=[['good','سالم کامل *'],['waste','ضایعات'],['rework','دوباره‌کاری'],['packs','بستهٔ کامل آماده'],['size','تعداد در هر بسته']]
const step=ref(0),full=ref(false)
const steps=['روز و شیفت','محصولات','زمان توقف','مرور و ارسال']
const fa=x=>x===''||x==null?'ثبت نشده':digits(x).replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
function go(n){
 step.value=n;message.value='';window.scrollTo(0,0)
}
function mode(){full.value=!full.value;go(0)}
let id
function start(){
 step.value=0;full.value=false
 form.value=initial()
 form.value.date=tehranToday()
 id=crypto.randomUUID()
 done.value=false;message.value=''
}
onMounted(start)
function convert(obj,fields){
 const out={...obj}
 for(const [key] of fields){
  const value=digits(obj[key]).trim()
  out[key]=!value?null:/^\d+$/.test(value)?Number(value):NaN
 }
 return out
}
async function send(){
 if(busy.value||done.value)return
 const value=convert(form.value,resources)
 value.id=id;value.shop=Number(value.shop)
 value.rows=value.rows.map(r=>convert(r,figures))
 if(step.value===0&&!full.value){
  if(!solar(value.date)||solar(value.date)>tehranToday()){message.value='تاریخ شمسی امروز یا روزهای قبل را بنویسید.';return}
  if(![value.people,value.machines].every(n=>n===null||Number.isInteger(n)&&n>=0&&n<=1000)){message.value='تعداد نفر و چرخ باید عددی از صفر تا ۱۰۰۰ باشد.';return}
  go(1);return
 }
 if(step.value===1&&!full.value){
  if(!parseDaily({...value,power:null,setup:null,other:null})){message.value='کد هر مدل باید عددی و بدون تکرار باشد. تعدادها را با عدد صحیح بنویسید و برای بسته، اندازه را هم وارد کنید.';return}
  go(2);return
 }
 const data=parseDaily(value)
 if(!data){message.value='تاریخ، کارگاه، شیفت، کد عددی غیرتکراری، واحد و تعداد سالم را بررسی کنید. برای بسته، اندازه را بنویسید. مجموع دقایق نباید از یک روز بیشتر شود.';return}
 if(step.value!==3){go(3);return}
 busy.value=true;message.value=''
 try{
  const response=await fetch('/api/saba-daily-inbox',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(response.status===202&&(await response.json()).status==='pending'){
   form.value=initial();done.value=true;window.scrollTo(0,0)
  }else message.value=response.status===429?'ارسال تکراری است یا تعداد ارسال‌ها زیاد شده است. پیش از تلاش دوباره با سرپرست بررسی کنید.':'گزارش تأیید نشد. ورودی‌ها را بررسی کنید و بعد دوباره تلاش کنید.'
 }catch{message.value='پاسخ دریافت نشد. با همین فرم دوباره تلاش کنید.'}
 finally{busy.value=false}
}
</script>
<template>
 <div dir="rtl" class="daily-send">
  <button type="button" class="light" :disabled="busy" @click="back">بازگشت به انتخاب کارگاه</button>
  <h2>گزارش روزانه کارگاه {{shop===1?'۱':'۲'}}</h2>
  <section v-if="done" role="status">
   <h2>گزارش دریافت شد و در انتظار بررسی است.</h2>
   <p>تا بررسی مدیر، این گزارش در آمار تولید حساب نمی‌شود.</p>
   <button @click="start">گزارش دیگری بنویسید</button>
  </section>
  <form v-else method="post" autocomplete="off" @submit.prevent="send">
   <button v-if="step!==3" type="button" class="mode" @click="mode">{{full?'فرم ساده، گام‌به‌گام':'نمایش فرم کامل'}}</button>
   <div v-if="!full" class="progress" aria-live="polite">
    <strong>فرم ساده · گام {{fa(step+1)}} از ۴ · {{steps[step]}}</strong>
    <div class="bars"><i v-for="n in 4" :class="{filled:n<=step+1}"></i></div>
   </div>
   <p v-if="step===0">موارد ستاره‌دار را پر کنید. برای مقدار نامعلوم، خانه را خالی بگذارید. نام یا اطلاعات مشتری ننویسید.</p>
   <fieldset v-if="step===0">
    <legend>چه روزی و کدام شیفت؟</legend>
    <div class="pairs">
     <label>تاریخ شمسی *<input required dir="ltr" maxlength="10" v-model="form.date"></label>
     <label>شیفت *<select required v-model="form.shift"><option value="">انتخاب کنید</option><option v-for="s in ['صبح','عصر','شب','کل روز']">{{s}}</option></select></label>
     <label v-for="[key,title] in resources.slice(0,2)">{{title}}<input inputmode="numeric" maxlength="5" v-model="form[key]"></label>
    </div>
   </fieldset>
   <template v-if="step===1||(full&&step===0)">
    <fieldset v-for="(row,i) in form.rows" :key="i">
     <legend>محصول {{fa(i+1)}}</legend>
     <p>برای ست، فقط ست‌های کامل را بشمارید. اجزا را به تعداد سالم اضافه نکنید.</p>
     <div class="pairs">
      <label>کد عددی مدل *<input required maxlength="18" inputmode="numeric" v-model.trim="row.code"></label>
      <label>واحد *<select required v-model="row.unit"><option value="">انتخاب کنید</option><option>عدد</option><option>ست</option><option>رول</option></select></label>
      <label v-for="[key,title] in figures.slice(0,3)">{{title}}<input inputmode="numeric" maxlength="7" :required="key==='good'" v-model="row[key]"></label>
     </div>
     <details :open="full||row.packs!==''||row.size!==''">
      <summary>بسته‌بندی (اختیاری)</summary>
      <div class="pairs"><label v-for="[key,title] in figures.slice(3)">{{title}}<input inputmode="numeric" maxlength="7" :required="key==='size'&&row.packs!==''" v-model="row[key]"></label></div>
     </details>
     <button v-if="form.rows.length>1" type="button" class="light" @click="form.rows.splice(i,1)">حذف این ردیف</button>
    </fieldset>
    <button class="light" type="button" v-if="form.rows.length<12" @click="form.rows.push(empty())">افزودن محصول دیگر</button>
   </template>
   <fieldset v-if="step===2||(full&&step===0)">
    <legend>چند دقیقه کار متوقف شد؟</legend>
    <p>هر دقیقه را فقط یک بار حساب کنید. برای برق، فقط مدت از دست رفتهٔ کار را بنویسید. اگر توقف نداشتید صفر بزنید.</p>
    <div class="pairs">
     <label v-for="[key,title] in resources.slice(2)">{{title}}<input inputmode="numeric" maxlength="5" v-model="form[key]"></label>
    </div>
   </fieldset>
   <section v-if="step===3" class="review">
    <h3>پیش از ارسال بررسی کنید</h3>
    <p>کارگاه {{fa(shop)}} · <bdi dir="ltr">{{fa(form.date)}}</bdi> · {{form.shift}}</p>
    <p v-for="[key,title] in resources">{{title}} — {{fa(form[key])}}</p>
    <article v-for="row in form.rows">
     <strong>مدل {{fa(row.code)}} · {{row.unit}}</strong>
     <p v-for="[key,title] in figures">{{title.replace(' *','')}} — {{fa(row[key])}}</p>
    </article>
    <p>پس از ارسال، امکان مشاهده یا ویرایش گزارش از این صفحه وجود ندارد.</p>
   </section>
   <p v-if="message" role="alert">{{message}}</p>
   <div class="actions">
    <button v-if="step>0" class="light" type="button" :disabled="busy" @click="go(full?0:step-1)">{{full?'ویرایش':'قبلی'}}</button>
    <button type="submit" :disabled="busy">{{busy?'در حال ارسال…':step===3?'ارسال برای بررسی مدیر':full||step===2?'مرور گزارش':'بعدی'}}</button>
   </div>
  </form>
 </div>
</template>
<style scoped>
.bars,.actions{display:flex;gap:9px}
.bars i{flex:1;height:6px;border-radius:4px;background:#d2e6e3}
.bars .filled{background:#076962}
.mode,summary{background:transparent;color:#075953;text-align:start;cursor:pointer;text-decoration:underline;line-height:48px;padding:0}
.review p{margin:4px 0}
.review article{border-top:1px solid #a7cbca;margin:12px 0;padding-top:12px}

.daily-send{max-width:720px;padding:0;font-size:16px}
h1{font-size:1.45rem}h2{font-size:1.15rem}
fieldset,section{min-width:0;margin:14px 0;background:white;border:1px solid var(--line);border-radius:16px;padding:16px}
legend{font-weight:bold}
.pairs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));gap:12px}
label{display:grid;align-content:end;min-width:0}
input,select,button{width:100%;min-width:0;font:inherit;min-height:48px;border-radius:10px}
input,select{padding:6px;border:1px solid #86a9ab}
button{margin:8px 0;background:#076962;color:white}
.light{background:#dcefed;color:#0a504d}
[role=alert]{color:#9b321b}
</style>