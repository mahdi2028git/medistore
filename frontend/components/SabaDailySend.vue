<script setup>
import {ref,onMounted} from 'vue'
import {digits,tehranToday} from '../shared/saba-survey.mjs'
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
let id
function start(){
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
 const data=parseDaily(value)
 if(!data){message.value='تاریخ، کارگاه، شیفت، کد عددی غیرتکراری، واحد و تعداد سالم را بررسی کنید. برای بسته، اندازه را بنویسید. مجموع دقایق نباید از یک روز بیشتر شود.';return}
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
   <p>بدون ورود ارسال کنید. نام، شماره تماس یا اطلاعات مشتری ننویسید. موارد ستاره‌دار لازم‌اند. برای مقدار نامعلوم، خانه را خالی بگذارید.</p>
   <fieldset :disabled="busy">
    <legend>کارگاه و زمان</legend>
    <div class="pairs">

     <label>تاریخ شمسی *<input required dir="ltr" maxlength="10" v-model="form.date"></label>
     <label>شیفت *<select required v-model="form.shift"><option value="">انتخاب کنید</option><option v-for="s in ['صبح','عصر','شب','کل روز']">{{s}}</option></select></label>
     <label v-for="[key,title] in resources">{{title}}<input inputmode="numeric" maxlength="5" v-model="form[key]"></label>
    </div>
    <small>زمان برق و آماده‌سازی را در سایر توقف‌ها دوباره ننویسید.</small>
   </fieldset>
   <fieldset v-for="(row,i) in form.rows" :key="i" :disabled="busy">
    <legend>مدل {{(i+1).toLocaleString('fa-IR')}}</legend>
    <p>فقط محصول کامل را بشمارید. قطعات ست را به سالم اضافه نکنید. تعداد بستهٔ آماده جداست.</p>
    <div class="pairs">
     <label>کد عددی مدل *<input required maxlength="18" inputmode="numeric" v-model.trim="row.code"></label>
     <label>واحد *<select required v-model="row.unit"><option value="">انتخاب کنید</option><option>عدد</option><option>ست</option><option>رول</option></select></label>
     <label v-for="[key,title] in figures">{{title}}<input inputmode="numeric" maxlength="7" :required="key==='good'||(key==='size'&&row.packs!=='')" v-model="row[key]"></label>
    </div>
    <button v-if="form.rows.length>1" type="button" class="light" @click="form.rows.splice(i,1)">حذف این ردیف</button>
   </fieldset>
   <button class="light" type="button" :disabled="busy" v-if="form.rows.length<12" @click="form.rows.push(empty())">افزودن مدل</button>
   <p v-if="message" role="alert">{{message}}</p>
   <button type="submit" :disabled="busy">{{busy?'در حال ارسال…':'ارسال برای بررسی مدیر'}}</button>
   <p>پس از ارسال، امکان مشاهده یا ویرایش گزارش از این صفحه وجود ندارد.</p>
  </form>
 </div>
</template>
<style scoped>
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