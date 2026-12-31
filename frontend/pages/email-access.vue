<script setup>
import EmailOtpEntry from '../components/EmailOtpEntry.vue'
useSeoMeta({title:'تأیید ایمیل و بازیابی رمز | مدیتوس',robots:'noindex, nofollow'})
useHead({meta:[{name:'referrer',content:'no-referrer'}]})
const {data:status}=await useFetch('/api/customer-email/status',{default:()=>({enabled:false})})
const route=useRoute()
const googleMode=route.query.mode==='google',verifyMode=route.query.mode==='verify'
const accountEmail=ref(''),googleEmail=ref(''),online=ref(true)
const verifyOnly=computed(()=>verifyMode||!!accountEmail.value&&!resetFirst)
const ready=ref(false),repeat=ref(''),resetFirst=route.query.mode==='reset'
const next=['cart','orders','account','production-register'].includes(route.query.next)?route.query.next:'account'
const completed=ref('')
const manualCode=ref(''), manualMode=ref(resetFirst?'reset':'verify'),manualVisible=ref(false)
const validCode=value=>/^(?:[0-9۰-۹٠-٩]{6}|[a-f0-9]{64})$/.test(value)
const shortCode=value=>/^[0-9۰-۹٠-٩]{6}$/.test(value)
async function pasteCode(){try{const value=(await navigator.clipboard.readText()).trim();if(!validCode(value))throw Error();manualCode.value=value;message.value=''}catch{message.value='کد را از ایمیل کپی کنید و در فیلد بچسبانید یا دستی بنویسید.'}}
function enterCode(){const value=manualCode.value.trim();if(validCode(value)){token.value=value;purpose.value=manualMode.value;manualCode.value='';message.value=''}}
const email=ref(''), password=ref(''), purpose=ref(''), token=ref(''), busy=ref(false), message=ref('')
function readLink(){
 const fragment=new URLSearchParams(location.hash.slice(1))
 const mode=fragment.get('purpose'),value=fragment.get('token')||''
 if(['reset','verify'].includes(mode)&&/^[a-f0-9]{64}$/.test(value)){ password.value=repeat.value=message.value=manualCode.value=completed.value='';purpose.value=mode; token.value=value }
 if(location.hash)history.replaceState(history.state,'',location.pathname+location.search)
}
onMounted(async()=>{
 readLink()
 try{
  if(googleMode){const r=await $fetch('/api/customer-google/status',{cache:'no-store',retry:0});if(['email_method','verify_google_email'].includes(r?.prefill?.reason))googleEmail.value=r.prefill.email}
  else if(!resetFirst){const me=await $fetch('/api/me',{cache:'no-store',retry:0});if(me?.role==='customer')accountEmail.value=me.email||''}
 }catch{}
 ready.value=true;window.addEventListener('hashchange',readLink)
})
onBeforeUnmount(()=>window.removeEventListener('hashchange',readLink))
async function run(action){
 if(busy.value||!status.value?.enabled)return
 if(action==='finish'&&purpose.value==='reset'&&(password.value.length<9||password.value.length>128)){message.value='رمز عبور جدید باید ۹ تا ۱۲۸ کاراکتر باشد.';return}
 if(action==='finish'&&purpose.value==='reset'&&password.value!==repeat.value){message.value='تکرار رمز عبور جدید با رمز عبور جدید یکسان نیست.';return}
 busy.value=true;message.value=''
 try{
  if(action==='finish'){
   await $fetch('/api/customer-email/finish',{method:'POST',body:{purpose:purpose.value,token:token.value,email:purpose.value==='reset'?email.value:undefined,password:purpose.value==='reset'?password.value:undefined,confirmPassword:purpose.value==='reset'?repeat.value:undefined}})
   completed.value=purpose.value
   message.value=purpose.value==='reset'?'رمز تغییر کرد. دوباره وارد حساب شوید.':'ایمیل حساب تأیید شد.'
   token.value='';password.value='';repeat.value=''
  }else{
   await $fetch('/api/customer-email/start',{method:'POST',body:{purpose:action,email:action==='reset'?email.value:undefined}})
   manualMode.value=action;manualVisible.value=true
   message.value=action==='reset'?'اگر بازیابی برای این حساب فعال باشد، پیام بازیابی برایتان فرستاده می‌شود.':'در صورت فعال بودن این حساب، پیام تأیید به ایمیل‌تان فرستاده می‌شود.'
  }
 }catch(e){message.value=e.statusCode===401?'ابتدا با همان حساب وارد مدیتوس شوید.':action==='finish'?'کد یا لینک معتبر نیست، منقضی شده یا به حساب دیگری تعلق دارد.':'درخواست انجام نشد. کمی بعد دوباره امتحان کنید.'}
 finally{busy.value=false}
}
</script>
<template>
 <main dir="rtl" class="email-access">
  <h1>{{googleMode||verifyOnly?'تأیید ایمیل':'تأیید ایمیل و بازیابی رمز'}}</h1>
  <p v-if="!ready" role="status">در حال آماده‌سازی…</p>
  <template v-else-if="googleMode">
   <template v-if="googleEmail&&status?.authEnabled">
    <p>ایمیل حساب گوگل:</p><strong><bdi>{{googleEmail}}</bdi></strong>
    <p>کد تأیید را دریافت کنید تا وارد مدیتوس شوید یا حساب جدیدتان ساخته شود.</p>
    <EmailOtpEntry :email="googleEmail" :online="online" :auto-send="false" @use-password="navigateTo('/login?next='+next)" @unavailable="()=>{}"/>
   </template>
   <p v-else>دریافت کد این حساب فعلاً در دسترس نیست. دوباره از صفحه ورود اقدام کنید.</p>
  </template>
  <p v-else-if="!status?.enabled">این امکان هنوز فعال نیست.</p>
  <template v-else-if="completed"><p role="status">{{message}}</p><a v-if="completed==='reset'" :href="'/login?next='+next">ورود با رمز جدید</a><a v-else :href="next==='production-register'?'/production/register':'/'+next">ادامه به حساب یا خرید</a></template>
  <form v-else-if="token" @submit.prevent="run('finish')">
   <label v-if="purpose==='reset'&&shortCode(token)">ایمیل حساب<input v-model.trim="email" type="email" autocomplete="email" dir="ltr" required maxlength="254"></label>
   <label v-if="purpose==='reset'">رمز عبور جدید (حداقل ۹ کاراکتر)<input v-model="password" type="password" autocomplete="new-password" required minlength="9" maxlength="128"></label>
   <label v-if="purpose==='reset'">تکرار رمز عبور جدید<input v-model="repeat" type="password" autocomplete="new-password" required minlength="9" maxlength="128"></label>
   <button type="button" class="secondary" :disabled="busy" @click="token='';password='';repeat='';message=''">درخواست لینک تازه</button>
   <button :disabled="busy">{{ purpose==='reset'?'ثبت رمز جدید':'تأیید ایمیل' }}</button>
  </form>
  <template v-else-if="verifyOnly">
   <template v-if="accountEmail">
    <p>ایمیل حساب شما:</p><strong><bdi>{{accountEmail}}</bdi></strong>
    <button :disabled="busy" @click="run('verify')">{{manualVisible?'ارسال مجدد کد':'دریافت کد تأیید'}}</button>
    <form v-if="manualVisible" @submit.prevent="purpose='verify';token=manualCode.trim();run('finish')">
     <label>کد ۶ رقمی ایمیل<input v-model.trim="manualCode" dir="ltr" inputmode="numeric" required maxlength="64" pattern="[0-9۰-۹٠-٩]{6}|[a-f0-9]{64}" autocomplete="one-time-code"></label>
     <button :disabled="busy">تأیید ایمیل</button>
    </form>
   </template>
   <p v-else>ابتدا با حساب خود وارد مدیتوس شوید.</p>
  </template>
  <template v-else>
   <button v-if="!resetFirst" :disabled="busy" @click="run('verify')">ارسال تأیید به ایمیل حسابِ واردشده</button>
   <p v-if="!status.publicEnabled">این امکان در حال حاضر فقط برای حساب آزمایشی مجاز است.</p>
   <p>برای بازیابی، ایمیلی را بنویسید که قبلاً در حساب خود تأیید کرده‌اید.</p>
   <form @submit.prevent="run('reset')">
    <label>ایمیل حساب<input v-model="email" type="email" autocomplete="email" required maxlength="254"></label>
    <button :disabled="busy">درخواست بازیابی رمز</button>
   </form>
   <details :open="manualVisible"><summary>کد ایمیل را دارم</summary><form @submit.prevent="enterCode">
    <label>نوع کد <select v-model="manualMode"><option value="verify">تأیید ایمیل</option><option value="reset">بازیابی رمز</option></select></label>
    <label>کد ۶ رقمی ایمیل<input v-model.trim="manualCode" dir="ltr" inputmode="numeric" required maxlength="64" pattern="[0-9۰-۹٠-٩]{6}|[a-f0-9]{64}" autocomplete="one-time-code"></label>
    <button type="button" class="secondary" :disabled="busy" @click="pasteCode">چسباندن کد</button>
    <button>ادامه با کد ایمیل</button>
   </form></details>

  </template>
  <p v-if="message&&!completed" role="status">{{message}}</p>
  <a v-if="!completed" :href="'/login?next='+next">بازگشت به ورود</a>
 </main>
</template>
<style scoped>
.email-access{max-width:38rem;margin:2rem auto;padding:1rem}
.email-access form,.email-access label{display:grid;gap:.7rem;margin-block:1rem}
.email-access button{width:fit-content}.email-access input{min-width:0;max-width:100%;font-size:16px;padding:.55rem}
.email-access a{display:block;margin-top:1rem}
</style>
