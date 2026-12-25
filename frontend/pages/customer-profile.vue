<script setup>
useSeoMeta({title:'تکمیل حساب | مدیتوس',robots:'noindex, nofollow'})
useHead({meta:[{name:'referrer',content:'no-referrer'}]})
const {data:profile,pending,error,refresh}=useFetch('/api/customer-profile',{server:false})
const fields=reactive({name:'',province:'',city:'',address:'',postalCode:''})
let initialized=false
watch(profile,value=>{if(value&&!initialized){initialized=true;for(const key of Object.keys(fields))fields[key]=key==='name'&&value.name==='کاربر مدیتوس'?'':value[key]||''}},{immediate:true})
const email=ref(''),code=ref(''),currentPassword=ref(''),changing=ref(false),sent=ref(false),busy=ref(false),message=ref(''),problem=ref(false)
async function run(action){
 if(busy.value)return
 busy.value=true;problem.value=false;message.value=''
 try{
  const result=await $fetch('/api/customer-profile',{method:'POST',body:action==='save'?{action,...fields}:action==='send-email'?{action,email:email.value,...(changing.value?{currentPassword:currentPassword.value}:{})}:{action,token:code.value.trim(),...(changing.value?{currentPassword:currentPassword.value}:{})}})
  if(action==='save'){profile.value={...profile.value,...result};message.value='اطلاعات حساب ذخیره شد.'}
  else if(action==='send-email'){sent.value=true;code.value='';currentPassword.value='';message.value='کد تأیید به ایمیل شما ارسال شد.'}
  else{const changed=changing.value;sent.value=false;email.value='';code.value='';currentPassword.value='';changing.value=false;profile.value={...profile.value,...result};message.value=changed?'ایمیل جدید تأیید شد و جایگزین ایمیل قبلی شد.':'ایمیل تأیید و به حساب شما اضافه شد.'}
 }catch(e){problem.value=true;message.value=e.data?.message||'درخواست انجام نشد. کمی بعد دوباره تلاش کنید.'}
 finally{busy.value=false}
}
function changeEmail(){sent.value=false;code.value='';currentPassword.value='';message.value=''}
function cancelEmailChange(){changeEmail();changing.value=false;email.value=''}
onBeforeUnmount(()=>{currentPassword.value='';code.value=''})
</script>
<template>
 <main dir="rtl" class="profile-page">
  <h1>تکمیل حساب</h1>
  <a href="/account">بازگشت به حساب من</a>
  <p v-if="pending" role="status">در حال دریافت اطلاعات…</p>
  <template v-else-if="error||!profile"><p role="status">ابتدا وارد حساب مشتری شوید یا دوباره تلاش کنید.</p><a href="/login">ورود به مدیتوس</a> <button type="button" class="secondary" @click="refresh()">تلاش دوباره</button></template>
  <template v-else>
   <section>
    <h2>اطلاعات شخصی و نشانی</h2>
    <p>نشانی را برای خریدهای بعدی ذخیره کنید. تکمیل نشانی اختیاری است.</p>
    <form @submit.prevent="run('save')">
     <label>نام و نام خانوادگی<input v-model.trim="fields.name" autocomplete="name" required minlength="2" maxlength="100"></label>
     <label>استان<input v-model.trim="fields.province" autocomplete="address-level1" maxlength="80"></label>
     <label>شهر<input v-model.trim="fields.city" autocomplete="address-level2" maxlength="80"></label>
     <label>نشانی کامل<textarea v-model.trim="fields.address" autocomplete="street-address" rows="3" maxlength="500" placeholder="خیابان، کوچه، پلاک و واحد"></textarea></label>
     <label>کد پستی (اختیاری)<input v-model.trim="fields.postalCode" inputmode="numeric" autocomplete="postal-code" dir="ltr" maxlength="20"></label>
     <button :disabled="busy">ذخیره اطلاعات</button>
    </form>
   </section>
   <section>
    <h2>ایمیل / جیمیل</h2>
    <template v-if="profile.email&&!changing">
     <p><bdi>{{profile.email}}</bdi></p>
     <p v-if="profile.emailVerified">ایمیل تأیید شده است.</p>
     <a v-else href="/email-access?next=account">تأیید ایمیل حساب</a>
     <a v-if="profile.emailVerified" href="/email-access?mode=reset&next=account">{{profile.hasPassword?'تغییر یا بازیابی رمز عبور':'ساخت رمز عبور (اختیاری)'}}</a>
     <button v-if="profile.canChangeEmail&&profile.emailAvailable" type="button" class="secondary" :disabled="busy" @click="changing=true">تغییر ایمیل</button>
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
     <label>کد تأیید ایمیل<input v-model.trim="code" dir="ltr" autocomplete="off" required maxlength="64" pattern="[a-f0-9]{64}" autocapitalize="off" spellcheck="false"></label>
     <label v-if="changing">رمز فعلی<input v-model="currentPassword" type="password" autocomplete="current-password" maxlength="128" required dir="ltr"></label>
     <button :disabled="busy">{{changing?'تأیید و تغییر ایمیل':'تأیید و افزودن ایمیل'}}</button>
     <button v-if="changing" type="button" class="secondary" :disabled="busy" @click="cancelEmailChange">انصراف</button>
     <button type="button" class="secondary" :disabled="busy" @click="changeEmail">تغییر ایمیل یا درخواست کد تازه</button>
    </form>
   </section>
   <p v-if="message" :role="problem?'alert':'status'">{{message}}</p>
  </template>
 </main>
</template>
<style scoped>
.profile-page{max-width:38rem;margin:1.5rem auto;padding:1rem}
.profile-page section{margin:1rem 0;padding:1rem;border:1px solid #d5e5e8;border-radius:12px}
.profile-page form,.profile-page label{display:grid;gap:.55rem;margin-block:.6rem}
.profile-page input,.profile-page textarea{width:100%;min-height:44px;font-size:16px;padding:.5rem;box-sizing:border-box}
.profile-page a{display:inline-block;margin:.4rem 0}
</style>
