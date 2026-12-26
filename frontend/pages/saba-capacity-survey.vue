<script setup>
import {ref,onMounted} from 'vue'
import SabaSurvey from '../components/SabaSurvey.vue'
definePageMeta({layout:'production',path:'/production/capacity-survey',alias:['/dashboard/saba-capacity-survey']})
useHead({title:'پرسشنامهٔ تدوین برنامه و ارزیابی ظرفیت تولید برای تضمین سفارش',meta:[{name:'robots',content:'noindex, nofollow'}]})
const state=ref('checking'),account=ref(null)
onMounted(async()=>{
 try{
  const session=await $fetch('/api/admin/session',{cache:'no-store',retry:0})
  if(session?.role==='admin'&&typeof session.sabaDraftId==='string')account.value=session.sabaDraftId
  state.value=session?.role==='admin'?'ready':'denied'
 }catch{state.value='denied'}
})
</script>
<template>
 <main class="workshop" dir="rtl">
  <a href="/production/calculator/">بازگشت به تولیدیار</a> · <NuxtLink to="/production/daily-report">ثبت گزارش روزانه (ورود اعضای صبا)</NuxtLink>
  <template v-if="state==='ready'">
   <h1>پرسشنامهٔ تدوین برنامه و ارزیابی ظرفیت تولید برای تضمین سفارش</h1>
   <p>ویژهٔ کارگاه‌های صبا. این ارزیابی برای تصمیم‌گیری قبل از پذیرش سفارش است و به‌تنهایی قول تحویل یا ثبت سفارش نیست.</p>
   <SabaSurvey :draft-account="account"/>
  </template>
  <p v-else-if="state==='checking'" role="status">در حال بررسی دسترسی…</p>
  <a v-else href="/dashboard">ورود به مدیریت</a>
 </main>
</template>
<style>
.workshop{max-width:940px;margin:auto;padding:clamp(10px,3vw,26px);line-height:1.8;color:#142f37}
.workshop .survey{background:white;border:1px solid #d5e0e1;border-radius:16px;padding:clamp(12px,3vw,24px);margin-top:12px}
.workshop h3,.workshop h4{margin:10px 0}
.workshop p{margin:8px 0;font-size:14px}
.workshop input,.workshop select{border:1px solid #aebfc2;border-radius:8px;padding:8px;font:inherit;min-height:42px;background:white}
.workshop button{min-height:44px;border-radius:10px;background:#145e57;color:white;border:0;padding:8px 12px;cursor:pointer}
.workshop button:disabled{opacity:.55;cursor:default}
.workshop input[type=checkbox]{min-height:20px}
@page{size:A4 landscape;margin:10mm}@media print{.workshop{max-width:none;padding:0;margin:0;line-height:1.45}.workshop>a,.workshop>h1,.workshop>p{display:none}}
</style>
