<script setup>
import {onMounted,ref,onBeforeUnmount} from 'vue'
const profile=ref(null),pending=ref(true),failed=ref(false)
let active=true
async function load(){
 pending.value=true;failed.value=false
 try{const data=await $fetch('/api/customer-profile',{retry:0});if(active)profile.value=data}
 catch{if(active){profile.value=null;failed.value=true}}
 finally{if(active)pending.value=false}
}
onMounted(load)
onBeforeUnmount(()=>{active=false;profile.value=null})
</script>
<template>
 <section class="account-details" aria-label="اطلاعات حساب">
  <h3>اطلاعات حساب من</h3>
  <p v-if="pending" role="status">در حال دریافت اطلاعات حساب…</p>
  <p v-else-if="failed" role="status">دریافت اطلاعات حساب ممکن نشد. <button type="button" class="secondary" @click="load">تلاش دوباره</button></p>
  <dl v-else-if="profile">
   <div><dt>نام و نام خانوادگی</dt><dd>{{profile.name==='کاربر مدیتوس'?'تکمیل نشده':profile.name}}</dd></div>
   <div><dt>شماره همراه</dt><dd v-if="profile.mobile"><bdi>{{profile.mobile}}</bdi> <small>تأیید شده</small></dd><dd v-else>ثبت نشده</dd></div>
   <div><dt>ایمیل</dt><dd v-if="profile.email"><bdi>{{profile.email}}</bdi> <small>{{profile.emailVerified?'تأیید شده':'تأیید نشده'}}</small></dd><dd v-else>ثبت نشده</dd></div>
   <div><dt>استان و شهر</dt><dd>{{[profile.province,profile.city].filter(Boolean).join('، ')||'ثبت نشده'}}</dd></div>
   <div><dt>نشانی</dt><dd>{{profile.address||'ثبت نشده'}}</dd></div>
   <div><dt>موقعیت روی نقشه</dt><dd>{{profile.latitude!==null&&profile.latitude!==undefined&&profile.longitude!==null&&profile.longitude!==undefined?'ثبت شده':'ثبت نشده'}}</dd></div>
   <div><dt>کد پستی</dt><dd><bdi>{{profile.postalCode||'ثبت نشده'}}</bdi></dd></div>
  </dl>
  <p v-if="profile?.mobile">رمز عبور اختیاری است؛ با شماره همراه و کد تأیید نیز می‌توانید وارد شوید.</p>
  <div class="account-detail-actions"><a class="page-link" href="/customer-profile">تکمیل حساب / ویرایش اطلاعات</a><a v-if="profile?.emailVerified" class="page-link" href="/customer-profile#password-settings">تنظیم / تغییر رمز عبور (اختیاری)</a></div>
 </section>
</template>
<style scoped>
.account-details{margin:1rem 0;padding:1rem;border:1px solid #d5e5e8;border-radius:12px}
.account-details dl{display:grid;gap:.7rem;margin:1rem 0}
.account-details dl div{display:grid;grid-template-columns:minmax(7rem,1fr) minmax(0,2fr);gap:.5rem;padding-bottom:.5rem;border-bottom:1px solid #e4eeee}
.account-detail-actions{display:flex;flex-wrap:wrap;gap:.65rem;align-items:center;margin-top:.7rem}.account-details dt{font-weight:600}.account-details dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}.account-details small{color:#31576a}
@media(max-width:480px){.account-details dl div{grid-template-columns:1fr}}
</style>
