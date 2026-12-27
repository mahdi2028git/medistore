<script setup>
import {workshopLoginReturn} from '../shared/saba-workshop-login.mjs'
import {postCustomerAuth,customerAuthNext} from '../shared/customer-landing.mjs'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { beginWebOtp } from '../utils/one-time-code.mjs'
const props=defineProps({linkMode:Boolean,online:{type:Boolean,default:true},embedded:Boolean,embeddedPhone:{type:String,default:''},panelMode:Boolean})
const route=useRoute()
const emit=defineEmits(['availability','busy-change','use-email','unavailable'])
const repeat=ref(''),providerUnavailable=ref(false)
function recover(){
 if(!props.linkMode&&enabled.value&&resetEnabled.value&&!busy.value){
  if(!recovery.value||done.value)changeMode('reset')
  expanded.value=true
 }
}
function closeEmbedded(){if(props.embedded){reset();done.value=false;recovery.value=false;expanded.value=false;phone.value=''}}
defineExpose({recover,closeEmbedded})
const resetEnabled=ref(false),recovery=ref(false),statusLoaded=ref(false)
const enabled=ref(false),expanded=ref(false),phone=ref(''),code=ref(''),password=ref('')
const challenge=ref(null),validUntil=ref(0),retryAt=ref(0),now=ref(Date.now()),busy=ref(false),notice=ref(''),error=ref(''),done=ref(false)
const seconds=computed(()=>Math.max(0,Math.ceil((retryAt.value-now.value)/1000)))
const expired=computed(()=>challenge.value&&validUntil.value<=now.value)
const purpose=computed(()=>props.linkMode?'link':recovery.value?'reset':'auth')
let timer,stopWebOtp=()=>{},autofillGeneration=0
function cancelAutofill(){autofillGeneration++;stopWebOtp();stopWebOtp=()=>{}}
watch(expanded,value=>{if(!value)cancelAutofill()})
watch(expired,value=>{if(value)cancelAutofill()})
watch(()=>props.online,value=>{if(!value)cancelAutofill()})
onMounted(async()=>{
 timer=setInterval(()=>{now.value=Date.now()},1000)
 try{const status=await $fetch('/api/customer-sms/status');enabled.value=status.enabled===true;resetEnabled.value=status.resetEnabled===true;emit("availability",enabled.value&&resetEnabled.value)}catch{}finally{statusLoaded.value=true}
})
onUnmounted(()=>{clearInterval(timer);cancelAutofill()})
watch(()=>props.embeddedPhone, value=>{
 if(!props.embedded)return
 if(!value){closeEmbedded();return}
 reset();done.value=false;recovery.value=false;phone.value=value;expanded.value=true
},{immediate:true})
watch(busy,value=>emit('busy-change',value))
watch([()=>props.embeddedPhone,statusLoaded,enabled],([phone,loaded,ready])=>{if(props.embedded&&phone&&loaded&&!ready&&!recovery.value&&!props.linkMode)emit('unavailable')},{immediate:true})
watch([()=>props.embeddedPhone,enabled],([value,ready])=>{if(props.embedded&&value&&ready&&!recovery.value&&!challenge.value&&!busy.value)void send()})

function clear(){error.value='';notice.value='';providerUnavailable.value=false}
function changeMode(value){reset();done.value=false;recovery.value=value==='reset'}
function reset(){cancelAutofill();clear();repeat.value='';challenge.value=null;code.value='';password.value='';validUntil.value=0}
function changeNumber(){reset();if(props.embedded&&!recovery.value)emit('use-email');else phone.value=''}
function report(err,fallback){error.value=err.data?.message||fallback}
async function send(){
 if(busy.value||seconds.value||!props.online)return
 cancelAutofill();clear();busy.value=true
 const generation=autofillGeneration
 let issuedId=null,earlyCode=''
 // Start listening before requesting SMS; accept early result only after the new challenge succeeds.
 if(typeof window!=='undefined')stopWebOtp=beginWebOtp({navigator:window.navigator,secure:window.isSecureContext,OtpCredential:window.OTPCredential,accept:value=>{
  if(generation!==autofillGeneration)return
  if(!issuedId){earlyCode=value;return}
  if(challenge.value===issuedId&&!expired.value&&!code.value)code.value=value
 }})
 try{
  const x=await $fetch('/api/customer-sms/start',{method:'POST',body:{phone:phone.value,purpose:purpose.value,...(props.linkMode?{password:password.value}:{})}})
  issuedId=x.challengeId;challenge.value=issuedId;code.value=generation===autofillGeneration?earlyCode:'';now.value=Date.now();validUntil.value=now.value+x.expiresIn*1000;retryAt.value=now.value+x.retryAfter*1000
  notice.value=recovery.value?'اگر این شماره قبلاً به حساب ایمیلی وصل و تأیید شده باشد، پیامک بازیابی می‌رسد.':'کد تأیید برای این شماره ارسال شد.'
 }catch(err){
  cancelAutofill()
  const status=err.statusCode||err.response?.status
  if(status===429||!status||status>=500){now.value=Date.now();retryAt.value=Math.max(retryAt.value,now.value+60000)}
  if(!status||status>=500||status===403||status===429){providerUnavailable.value=true;error.value='ارسال کد پیامکی فعلاً ممکن نیست. شماره واردشده حفظ شده است.';if(props.embedded&&!props.linkMode&&!recovery.value)emit('unavailable')}
  else report(err,'ارسال کد انجام نشد.')
 }finally{password.value='';busy.value=false}
}
async function verify(){
 if(busy.value||!challenge.value||expired.value||!props.online)return
 if(recovery.value&&(password.value.length<9||password.value.length>128)){error.value='رمز جدید باید ۹ تا ۱۲۸ کاراکتر باشد.';return}
 if(recovery.value&&password.value!==repeat.value){error.value='تکرار رمز جدید یکسان نیست.';return}
 cancelAutofill();clear();busy.value=true
 try{
  const r=await $fetch('/api/customer-sms/verify',{method:'POST',body:{purpose:purpose.value,challengeId:challenge.value,code:code.value,...(recovery.value?{password:password.value}:{})}})
  if(recovery.value){
   if(r.reset!==true)throw Error('reset not confirmed')
   reset();phone.value='';done.value=true;notice.value='رمز تغییر کرد. حالا با رمز جدید وارد شوید.'
  }else if(props.linkMode){
   if(r.linked!==true)throw Error('link not confirmed')
   reset();phone.value='';done.value=true;notice.value='شماره به همین حساب وصل شد. دفعهٔ بعد می‌توانید با پیامک وارد شوید.'
  }else{
   if(!r.user)throw Error('session not confirmed')
   const me=await $fetch('/api/me')
   if(me?.id!==r.user.id)throw Error('session not confirmed')
   window.location.assign(workshopLoginReturn(route.query)||postCustomerAuth(customerAuthNext(route.query.next,props.panelMode)))
  }
 }catch(err){
  report(err,'تأیید کد انجام نشد.')
 }finally{busy.value=false}
}
</script>
<template>
 <section v-if="enabled&&(!embedded||expanded)" class="sms" dir="rtl" aria-label="حساب پیامکی">
  <button v-if="!embedded" type="button" class="secondary" :aria-expanded="expanded" @click="expanded=!expanded">{{linkMode?'افزودن ورود پیامکی به این حساب':'ورود یا ثبت‌نام با پیامک'}}</button>
  <div v-if="expanded">
   <p v-if="linkMode&&!done&&!challenge">شمارهٔ همراه را به همین حساب وصل کنید تا سفارش‌های قبلی‌تان حفظ شود.</p>
   <div v-else-if="!linkMode&&!embedded&&!challenge" class="sms-tabs" aria-label="نوع حساب">
    <button type="button" class="secondary" :aria-pressed="!recovery" :disabled="busy" @click="changeMode(false)">ورود یا ثبت‌نام</button>
    <button v-if="resetEnabled" type="button" class="secondary" :aria-pressed="recovery" :disabled="busy" @click="changeMode('reset')">فراموشی رمز با پیامک</button>
   </div>
   <p v-if="!online" class="sms-hint">برای دریافت یا تأیید کد به اینترنت وصل شوید.</p>
   <form v-if="!done&&!challenge" class="sms-form" @submit.prevent="send">
    <p v-if="recovery">شماره‌ای را وارد کنید که قبلاً به حساب ایمیلی خود وصل کرده‌اید.</p>
    <label v-if="!embedded||recovery">شماره همراه<input v-model.trim="phone" type="tel" autocomplete="tel" dir="ltr" maxlength="24" placeholder="09123456789" required></label>
    <label v-if="linkMode">رمز فعلی حساب<input v-model="password" type="password" autocomplete="current-password" maxlength="128" dir="ltr" required></label>
    <button :disabled="busy||!!seconds||!online">{{busy?'در حال ارسال…':seconds?'دریافت دوباره تا '+seconds.toLocaleString('fa-IR')+' ثانیه':'دریافت کد تأیید'}}</button>
   </form>
   <form v-else-if="!done" class="sms-form" @submit.prevent="verify">
    <label>کد شش‌رقمی<input v-model.trim="code" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="6" minlength="6" required></label>
    <label v-if="recovery">رمز جدید (حداقل ۹ کاراکتر)<input v-model="password" type="password" autocomplete="new-password" minlength="9" maxlength="128" dir="ltr" required></label>
    <label v-if="recovery">تکرار رمز جدید<input v-model="repeat" type="password" autocomplete="new-password" minlength="9" maxlength="128" dir="ltr" required></label>
    <p v-if="expired" class="sms-hint">مهلت کد تمام شد. یک کد تازه بگیرید.</p>
    <button :disabled="busy||expired||!online">{{busy?'در حال بررسی…':linkMode?'تأیید شماره':recovery?'تغییر رمز':'تأیید و ورود'}}</button>
    <button v-if="!linkMode" type="button" class="secondary" :disabled="busy||!!seconds||!online" @click="send">{{seconds?'ارسال مجدد تا '+seconds.toLocaleString('fa-IR')+' ثانیه':'ارسال دوباره'}}</button>
    <button v-if="!embedded||recovery" type="button" class="secondary" :disabled="busy" @click="changeNumber">{{linkMode?'بازگشت':'تغییر شماره'}}</button>
   </form>
   <p v-if="notice" role="status">{{notice}}</p>
   <p v-if="error" role="alert" class="sms-error">{{error}}</p><div v-if="providerUnavailable&&!linkMode" class="sms-hint"><p>اگر قبلاً با ایمیل یا گوگل حساب ساخته‌اید، از همان روش وارد شوید. پیامک خودکار دوباره ارسال نمی‌شود.</p><button v-if="embedded" type="button" class="secondary" :disabled="busy" @click="emit('use-email')">تغییر به ورود با ایمیل</button></div>
  </div>
 </section>
 <p v-else-if="embedded&&embeddedPhone" role="status">{{statusLoaded?'ورود پیامکی در حال حاضر در دسترس نیست؛ دوباره تلاش کنید.':'در حال بررسی ورود پیامکی…'}}</p>
</template>
<style scoped>
.sms{margin-top:16px;padding-top:14px;border-top:1px solid #d5e5e8}.sms-form{display:grid;gap:10px;margin-top:12px}.sms-form label{display:grid;gap:4px;font-weight:700}.sms-form input{width:100%;min-height:44px}.sms-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.sms-tabs [aria-pressed=true]{border:2px solid #08786d}.sms-hint{font-size:.92rem;color:#31576a}.sms-error{color:#8e1638}
</style>
