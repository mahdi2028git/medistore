<script setup>
import CustomerAddressMap from './CustomerAddressMap.vue'
import {prepareProfileDraft,confirmedProfileSave} from '../utils/customer-profile-draft.mjs'
import {nextTick} from 'vue'
const emit=defineEmits(['session-ended'])
const {data:profile,pending,error,refresh}=useFetch('/api/customer-profile',{server:false})
const route=useRoute()
const passwordVisible=computed(()=>!!profile.value?.emailVerified)
watch(passwordVisible,async visible=>{if(visible&&route.hash==='#password-settings'&&typeof document!=='undefined'){await nextTick();document.getElementById('password-settings')?.scrollIntoView({block:'start'})}},{immediate:true,flush:'post'})
const fields=reactive({name:'',province:'',city:'',address:'',postalCode:'',latitude:null,longitude:null})
let initialized=false
watch(profile,value=>{if(value&&!initialized){initialized=true;for(const key of Object.keys(fields))fields[key]=key==='name'&&value.name==='کاربر مدیتوس'?'':key==='latitude'||key==='longitude'?value[key]??null:value[key]||''}},{immediate:true})
const passwordStage=ref(''),passwordToken=ref(''),newPassword=ref(''),repeatPassword=ref(''),passwordMessage=ref(''),passwordProblem=ref(false),passwordBusy=ref(false)
const email=ref(''),code=ref(''),currentPassword=ref(''),changing=ref(false),sent=ref(false),busy=ref(false),message=ref(''),problem=ref(false)
const saving=ref(false),saveMessage=ref(''),saveProblem=ref(false)
async function saveDetails(){
 if(busy.value)return
 saveMessage.value='';saveProblem.value=false
 const draft=prepareProfileDraft(fields)
 if(draft.error){saveProblem.value=true;saveMessage.value=draft.error;return}
 busy.value=true;saving.value=true;saveMessage.value='در حال ذخیره اطلاعات…'
 try{
  const result=await $fetch('/api/customer-profile',{method:'POST',body:{action:'save',...draft.values},retry:0,timeout:25000})
  if(!confirmedProfileSave(result,draft.values))throw Error('profile save not confirmed')
  profile.value={...profile.value,...result}
  for(const key of Object.keys(fields))fields[key]=key==='name'&&result.name==='کاربر مدیتوس'?'':key==='latitude'||key==='longitude'?result[key]??null:result[key]||''
  saveMessage.value='اطلاعات حساب با موفقیت ذخیره شد.'+(result.latitude!==null&&result.longitude!==null?' موقعیت نقشه نیز ثبت شد.':' موقعیت نقشه ثبت نشده است (اختیاری).')
 }catch(e){
  saveProblem.value=true;const status=e.statusCode||e.response?.status
  saveMessage.value=status===401?'نشست ورود منقضی شده است. دوباره وارد شوید.':status===403?'صفحه را از نشانی اصلی مدیتوس دوباره باز کنید.':status===400?(e.data?.message||'اطلاعات واردشده را بررسی کنید.'):status===413?'اطلاعات واردشده بیش از حد طولانی است.':'ذخیره اطلاعات تأیید نشد. اطلاعات واردشده حفظ شده است؛ دوباره تلاش کنید.'
 }finally{busy.value=false;saving.value=false}
}
async function run(action){
 if(busy.value)return
 busy.value=true;problem.value=false;message.value=''
 try{
  const result=await $fetch('/api/customer-profile',{method:'POST',body:action==='send-email'?{action,email:email.value,...(changing.value?{currentPassword:currentPassword.value}:{})}:{action,token:code.value.trim(),...(changing.value?{currentPassword:currentPassword.value}:{})}})
  if(action==='send-email'){sent.value=true;code.value='';currentPassword.value='';message.value='کد تأیید به ایمیل شما ارسال شد.'}
  else{const changed=changing.value;sent.value=false;email.value='';code.value='';currentPassword.value='';changing.value=false;profile.value={...profile.value,...result};message.value=changed?'ایمیل جدید تأیید شد و جایگزین ایمیل قبلی شد.':'ایمیل تأیید و به حساب شما اضافه شد.'}
 }catch(e){problem.value=true;const status=e.statusCode||e.response?.status;message.value=!status||status>=500?(action==='send-email'?'ارسال ایمیل انجام نشد. اطلاعات حساب محفوظ است؛ کمی بعد دوباره تلاش کنید.':'درخواست انجام نشد. کمی بعد دوباره تلاش کنید.'):status===429?'لطفاً کمی صبر کنید و دوباره تلاش کنید.':e.data?.message||'درخواست انجام نشد.'}
 finally{busy.value=false}
}
function setLocation(point){fields.latitude=point.latitude;fields.longitude=point.longitude}
async function pasteCode(target){
 try{
  const value=(await navigator.clipboard.readText()).trim()
  if(!/^(?:[0-9۰-۹٠-٩]{6}|[a-f0-9]{64})$/.test(value))throw Error()
  if(target==='password'){passwordToken.value=value;passwordProblem.value=false;passwordMessage.value=''}
  else{code.value=value;problem.value=false;message.value=''}
 }catch{const hint='کد را از ایمیل کپی کنید و در فیلد بچسبانید یا دستی بنویسید.';if(target==='password'){passwordProblem.value=true;passwordMessage.value=hint}else{problem.value=true;message.value=hint}}
}
function changeEmail(){sent.value=false;code.value='';currentPassword.value='';message.value=''}
function cancelEmailChange(){changeEmail();changing.value=false;email.value=''}
function startEmailChange(){clearPassword();changing.value=true}
function clearPassword(){passwordStage.value='';passwordToken.value='';newPassword.value='';repeatPassword.value='';passwordMessage.value='';passwordProblem.value=false}
async function managePassword(action){
 if(busy.value||!profile.value?.emailVerified||!profile.value.email)return
 passwordProblem.value=false;passwordMessage.value=''
 if(newPassword.value.length<12||newPassword.value.length>128){passwordProblem.value=true;passwordMessage.value='رمز عبور جدید باید ۱۲ تا ۱۲۸ کاراکتر باشد.';return}
 if(newPassword.value!==repeatPassword.value){passwordProblem.value=true;passwordMessage.value='تکرار رمز عبور جدید با رمز عبور جدید یکسان نیست.';return}
 if(action==='finish'&&(passwordStage.value!=='code'||!/^(?:[0-9۰-۹٠-٩]{6}|[a-f0-9]{64})$/.test(passwordToken.value.trim()))){passwordProblem.value=true;passwordMessage.value='کد تأیید ایمیل را وارد کنید.';return}
 busy.value=true;passwordBusy.value=true;passwordMessage.value=action==='send'?'در حال درخواست کد تأیید…':'در حال بررسی کد و ذخیره رمز…'
 try{
  if(action==='send'){
   await $fetch('/api/customer-email/start',{method:'POST',body:{purpose:'reset',email:profile.value.email},retry:0,timeout:25000})
   passwordToken.value='';passwordStage.value='code';passwordMessage.value='درخواست ثبت شد. کد تأیید را از ایمیل تأییدشده خود وارد کنید.'
  }else if(action==='finish'){
   await $fetch('/api/customer-email/finish',{method:'POST',body:{purpose:'reset',token:passwordToken.value.trim(),email:profile.value.email,password:newPassword.value,confirmPassword:repeatPassword.value},retry:0,timeout:25000})
   clearPassword();passwordStage.value='done';passwordMessage.value='رمز ذخیره شد. برای امنیت حساب دوباره وارد شوید.';emit('session-ended')
  }
 }catch(e){passwordProblem.value=true;passwordMessage.value=action==='finish'?'کد یا رمز را بررسی کنید. اگر نتیجه ذخیره نامشخص است، دوباره وارد شوید.':'درخواست انجام نشد. کمی بعد دوباره تلاش کنید.'}
 finally{busy.value=false;passwordBusy.value=false}
}
onBeforeUnmount(()=>{currentPassword.value='';code.value='';clearPassword()})
</script>
<template>
 <section dir="rtl" class="profile-page">
  <h1>تکمیل حساب</h1>
  <a href="/account">بازگشت به حساب من</a>
  <p v-if="pending" role="status">در حال دریافت اطلاعات…</p>
  <template v-else-if="passwordStage==='done'"><p role="status">رمز عبور ذخیره شد. برای امنیت دوباره وارد شوید.</p><a href="/login?next=account">ورود دوباره</a></template>
  <template v-else-if="error||!profile"><p role="status">ابتدا وارد حساب مشتری شوید یا دوباره تلاش کنید.</p><a href="/login">ورود به مدیتوس</a> <button type="button" class="secondary" @click="refresh()">تلاش دوباره</button></template>
  <template v-else>
   <p v-if="profile.mobile" class="password-optional-note">می‌توانید با شماره همراه و کد تأیید وارد شوید. ساخت رمز عبور و افزودن ایمیل اجباری نیست.</p>
   <a v-if="profile.emailVerified&&!changing" class="password-jump page-link" href="#password-settings">تنظیم / تغییر رمز عبور (اختیاری)</a>
   <section>
    <h2>اطلاعات شخصی و نشانی</h2>
    <p>اطلاعات را هر زمان خواستید تکمیل کنید. لازم نیست همه فیلدها را پر کنید.</p>
    <form novalidate @submit.prevent="saveDetails">
     <label>نام و نام خانوادگی (اختیاری)<input v-model.trim="fields.name" autocomplete="name" maxlength="100"></label>
     <label>استان<input v-model.trim="fields.province" autocomplete="address-level1" maxlength="80"></label>
     <label>شهر<input v-model.trim="fields.city" autocomplete="address-level2" maxlength="80"></label>
     <label>نشانی کامل<textarea v-model.trim="fields.address" autocomplete="street-address" rows="3" maxlength="500" placeholder="خیابان، کوچه، پلاک و واحد"></textarea></label>
     <label>کد پستی (اختیاری)<input v-model.trim="fields.postalCode" inputmode="numeric" autocomplete="postal-code" dir="ltr" maxlength="20"></label>
     <CustomerAddressMap :latitude="fields.latitude" :longitude="fields.longitude" :disabled="busy" @select="setLocation" />
     <button type="submit" :disabled="busy" :aria-busy="saving">{{saving?'در حال ذخیره…':'ذخیره اطلاعات'}}</button>
     <p v-if="saveMessage" class="save-feedback" :class="{'save-error':saveProblem}" :role="saveProblem?'alert':'status'">{{saveMessage}}</p>
    </form>
   </section>
   <section>
    <h2>ایمیل / جیمیل</h2>
    <template v-if="profile.email&&!changing">
     <p><bdi>{{profile.email}}</bdi></p>
     <p v-if="profile.emailVerified">ایمیل تأیید شده است.</p>
     <a v-else href="/email-access?next=account">تأیید ایمیل حساب</a>
     <button v-if="profile.canChangeEmail&&profile.emailAvailable" type="button" class="secondary" :disabled="busy" @click="startEmailChange">تغییر ایمیل</button>
     <p v-else-if="profile.emailAvailable&&!profile.canChangeEmail">برای تغییر ایمیل باید حساب رمز عبور داشته باشد و به ورود گوگل متصل نباشد.</p>
    </template>
    <p v-else-if="!profile.emailAvailable">افزودن ایمیل در حال حاضر در دسترس نیست.</p>
    <form v-else-if="!sent" @submit.prevent="run('send-email')">
     <p>{{changing?'برای تغییر ایمیل، رمز فعلی و کد تأیید ایمیل جدید لازم است.':'افزودن ایمیل اختیاری است. بعد از تأیید، ورود پیامکی همچنان فعال می‌ماند.'}}</p>
     <label v-if="changing">رمز فعلی<input v-model="currentPassword" type="password" autocomplete="current-password" required maxlength="128" dir="ltr"></label>
     <label>ایمیل یا جیمیل<input v-model.trim="email" type="email" dir="ltr" autocomplete="email" required maxlength="254"></label>
     <button :disabled="busy">ارسال کد تأیید ایمیل</button>
     <button v-if="changing" type="button" class="secondary" :disabled="busy" @click="cancelEmailChange">انصراف</button>
    </form>
    <form v-else @submit.prevent="run('verify-email')">
     <label>کد ۶ رقمی ایمیل<input v-model.trim="code" dir="ltr" inputmode="numeric" autocomplete="one-time-code" required maxlength="64" pattern="[0-9۰-۹٠-٩]{6}|[a-f0-9]{64}" autocapitalize="off" spellcheck="false"></label>
     <button type="button" class="secondary" :disabled="busy" @click="pasteCode('email')">چسباندن کد</button>
     <label v-if="changing">رمز فعلی<input v-model="currentPassword" type="password" autocomplete="current-password" maxlength="128" required dir="ltr"></label>
     <button :disabled="busy">{{changing?'تأیید و تغییر ایمیل':'تأیید و افزودن ایمیل'}}</button>
     <button v-if="changing" type="button" class="secondary" :disabled="busy" @click="cancelEmailChange">انصراف</button>
     <button type="button" class="secondary" :disabled="busy" @click="changeEmail">تغییر ایمیل یا درخواست کد تازه</button>
    </form>
   </section>
   <section v-if="profile.emailVerified&&!changing" id="password-settings">
    <h2>تنظیم / تغییر رمز عبور (اختیاری)</h2>
    <p>{{profile.hasPassword?'رمز عبور برای این حساب تنظیم شده است. در صورت تمایل آن را تغییر دهید.':'هنوز رمز عبور تنظیم نشده است. در صورت تمایل برای ورود با ایمیل و رمز، یک رمز انتخاب کنید.'}}</p>
    <p>این کار برای ذخیره اطلاعات حساب اجباری نیست. پس از تأیید کد ایمیل و ذخیره رمز، برای امنیت دوباره وارد می‌شوید.</p>
    <form novalidate @submit.prevent="managePassword(passwordStage==='code'?'finish':'send')">
     <label>رمز عبور جدید (حداقل ۱۲ کاراکتر)<input v-model="newPassword" type="password" dir="ltr" autocomplete="new-password" minlength="12" maxlength="128" required></label>
     <label>تکرار رمز عبور جدید<input v-model="repeatPassword" type="password" dir="ltr" autocomplete="new-password" minlength="12" maxlength="128" required></label>
     <template v-if="passwordStage==='code'">
      <label>کد ۶ رقمی ایمیل<input v-model.trim="passwordToken" dir="ltr" inputmode="numeric" autocomplete="one-time-code" required maxlength="64" pattern="[0-9۰-۹٠-٩]{6}|[a-f0-9]{64}" autocapitalize="off" spellcheck="false"></label>
      <button type="button" class="secondary" :disabled="busy" @click="pasteCode('password')">چسباندن کد</button>
     </template>
     <button type="submit" :disabled="busy" :aria-busy="passwordBusy">{{passwordBusy?'در حال بررسی…':passwordStage==='code'?'ذخیره رمز جدید':'ارسال کد تأیید ایمیل'}}</button>
     <button v-if="passwordStage==='code'" type="button" class="secondary" :disabled="busy" @click="managePassword('send')">درخواست کد تازه</button>
     <button v-if="passwordStage==='code'||newPassword||repeatPassword" type="button" class="secondary" :disabled="busy" @click="clearPassword">انصراف</button>
     <p v-if="passwordMessage" class="save-feedback" :class="{'save-error':passwordProblem}" :role="passwordProblem?'alert':'status'">{{passwordMessage}}</p>
    </form>
   </section>
   <p v-if="message" :role="problem?'alert':'status'">{{message}}</p>
  </template>
 </section>
</template>
<style scoped>
.profile-page{width:100%;max-width:38rem;min-width:0;box-sizing:border-box;margin:1.5rem auto;padding:clamp(.65rem,3vw,1rem)}
.profile-page section{width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:1rem 0;padding:clamp(.65rem,3vw,1rem);border:1px solid #d5e5e8;border-radius:12px}
.profile-page form,.profile-page label{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:.55rem;margin-block:.6rem}
.profile-page input,.profile-page textarea{width:100%;min-height:44px;font-size:16px;padding:.5rem;box-sizing:border-box}
.profile-page a{display:inline-block;margin:.4rem 0}
.password-jump{display:block!important;width:fit-content;padding:.6rem .8rem;border:1px solid #c5dfe0;border-radius:8px}#password-settings{scroll-margin-top:1rem}
.save-feedback{margin:.5rem 0 0;padding:.65rem .8rem;line-height:1.75;color:#17634c;background:#edf8f3;border:1px solid #c1e2d4;border-radius:8px}.save-feedback.save-error{color:#8e1638;background:#fff2f3;border-color:#efc5cc}
</style>
