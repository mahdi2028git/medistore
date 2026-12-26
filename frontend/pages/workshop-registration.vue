<script setup>
definePageMeta({layout:false,path:'/production/register'})
useHead({title:'ثبت‌نام کارکنان و کارگاه‌های صبا'})
const state=ref('checking'),name=ref(''),affiliation=ref(''),busy=ref(false),error=ref('')
const login='/login?next=production-register'
async function applyResult(result){
 state.value=result.state;name.value=result.name||''
 if(result.state==='admin')await navigateTo('/production',{replace:true})
 else if(result.state==='active'){
  const allowed=['/production/staff','/production/management','/production?workshop=1','/production?workshop=2','/production/workshop-report?workshop=1','/production/workshop-report?workshop=2','/account']
  if(allowed.includes(result.path))await navigateTo(result.path,{replace:true})
 }
}
async function load(){
 if(busy.value)return;busy.value=true;error.value=''
 try{await applyResult(await $fetch('/api/planning/workshop-registration',{cache:'no-store',retry:0}))}
 catch(e){if((e?.statusCode??e?.response?.status)===401)state.value='guest';else {state.value='error';error.value='بررسی وضعیت ثبت‌نام انجام نشد. دوباره تلاش کنید.'}}
 finally{busy.value=false}
}
async function submit(){
 if(state.value!=='unregistered'||!affiliation.value||busy.value)return
 busy.value=true;error.value=''
 try{await applyResult(await $fetch('/api/planning/workshop-registration',{method:'POST',body:{affiliation:affiliation.value},retry:0}))}
 catch(e){if((e?.statusCode??e?.response?.status)===401)state.value='guest';else error.value='ثبت درخواست انجام نشد. دوباره تلاش کنید.'}
 finally{busy.value=false}
}
onMounted(load)
</script>
<template>
 <main class="registration" dir="rtl">
  <header><img src="/meditoos-icon.png" alt="" width="44" height="44"><div><small>توسعه تجهیز صبا</small><h1>ثبت‌نام کارکنان و کارگاه‌ها</h1></div></header>
  <p v-if="state==='checking'" role="status">در حال بررسی حساب کاربری…</p>
  <section v-else-if="state==='guest'"><h2>ابتدا وارد حساب کاربری شوید</h2><p>اگر حساب ندارید، یک‌بار در مدیتوس ثبت‌نام کنید. سپس همین صفحه برای درخواست عضویت کارگاه باز می‌شود.</p><a class="primary" :href="login">ورود یا ایجاد حساب</a><a href="/dashboard?mode=owner">ورود مدیر اصلی</a></section>
  <section v-else-if="state==='unregistered'"><h2>درخواست عضویت در تولیدیار صبا</h2><p v-if="name">{{name}}، محل فعالیت خود را انتخاب کنید.</p><form @submit.prevent="submit"><label>محل فعالیت<select v-model="affiliation" required :disabled="busy"><option value="">انتخاب کنید</option><option value="workshop1">کارگاه ۱</option><option value="workshop2">کارگاه ۲</option><option value="office">دفتر / سایر</option></select></label><p>عضویت پس از بررسی و تعیین مسئولیت توسط مدیر فعال می‌شود.</p><button class="primary" :disabled="busy||!affiliation">{{busy?'در حال ثبت…':'ثبت درخواست عضویت'}}</button></form></section>
  <section v-else-if="state==='pending'"><h2>در انتظار تأیید مدیر</h2><p>درخواست شما ثبت شده است. پس از تأیید مدیر، به بخش مجاز تولید هدایت می‌شوید.</p><button class="primary" :disabled="busy" @click="load">بررسی وضعیت</button></section>
  <section v-else-if="state==='revoked'"><h2>دسترسی غیرفعال است</h2><p>برای فعال کردن دسترسی با مدیر صبا هماهنگ کنید.</p></section>
  <section v-else-if="state==='active'||state==='admin'"><p role="status">در حال ورود به بخش مجاز…</p><button :disabled="busy" @click="load">ادامه</button></section>
  <section v-else><button :disabled="busy" @click="load">تلاش مجدد</button></section>
  <p v-if="error" role="alert">{{error}}</p><footer><a href="/account">حساب کاربری</a><a href="/">بازگشت به فروشگاه</a></footer>
 </main>
</template>
<style scoped>
.registration{width:min(560px,calc(100% - 24px));margin:clamp(16px,6vh,60px) auto;padding:clamp(16px,4vw,30px);box-sizing:border-box;background:#fff;border:1px solid #d5e6e5;border-radius:20px;box-shadow:0 12px 40px #173a4b12;color:#183748}.registration header{display:flex;align-items:center;gap:12px;border-bottom:1px solid #dce8e7;padding-bottom:15px;margin-bottom:18px}.registration header small{font-size:12px;color:#527078}.registration h1{font-size:clamp(20px,4vw,27px);margin:2px 0}.registration h2{font-size:20px}.registration p{line-height:1.9;color:#456a70}.registration section,.registration form{display:grid;gap:10px}.registration label{display:grid;gap:6px}.registration select,.registration button,.registration .primary{font:inherit;min-height:44px;padding:10px 12px;border-radius:10px}.registration select{width:100%;border:1px solid #bed3d1;background:white}.registration .primary{background:#087b75;color:#fff;text-align:center;border:0;text-decoration:none}.registration button:disabled{opacity:.55}.registration a{color:#087b75}.registration footer{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid #dce8e7;margin-top:22px;padding-top:12px}.registration [role=alert]{color:#a03928}
</style>
