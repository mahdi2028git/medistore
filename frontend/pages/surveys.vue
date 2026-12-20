<script setup>
import {ref,onMounted} from 'vue'
useHead({link:[{rel:'icon',type:'image/svg+xml',sizes:'any',href:'/saba-surveys.svg?brand=1',tagPriority:'low'}],title:'پرسشنامه‌ها | تولیدیار صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const state=ref('loading')
onMounted(async()=>{
 try{
  const session=await $fetch('/api/admin/session',{cache:'no-store',retry:0})
  state.value=session?.role==='admin'?'ready':'denied'
 }catch{state.value='denied'}
})
</script>
<template>
 <main class="hub" dir="rtl">
  <template v-if="state==='ready'">
   <a class="back" href="/dashboard/saba-production-planner/">بازگشت به تولیدیار صبا</a>
   <div class="brand"><img src="/saba-surveys-company-logo.svg" width="1689" height="385" alt="نشان شرکت صبا"></div>
   <h1>پرسشنامه‌ها</h1>
   <section>
    <h2>گزارش روزانه</h2>
    <p>کارگاه را انتخاب کنید. تاریخ، تعداد سالم هر مدل و زمان توقف را در فرم همان روز بنویسید.</p>
    <div class="choices">
     <a href="/dashboard/saba-capacity-survey?workshop=1">فرم روزانه کارگاه ۱</a>
     <a href="/dashboard/saba-capacity-survey?workshop=2">فرم روزانه کارگاه ۲</a>
    </div>
   </section>
   <section>
    <h2>برنامهٔ ماهانه</h2>
    <p>در شش گام، از انتخاب ماه و کارگاه تا بررسی ظرفیت و چاپ برنامه پیش بروید.</p>
    <a href="/dashboard/saba-capacity-survey?monthly=1">دریافت برنامهٔ ماهانه</a>
   </section>
  </template>
  <p v-else-if="state==='loading'" role="status">در حال بررسی دسترسی…</p>
  <a v-else href="/dashboard">ورود به مدیریت</a>
 </main>
</template>
<style scoped>
.hub{max-width:680px;padding:clamp(16px,4vw,32px);font-size:16px;overflow-wrap:anywhere}
.brand{background:white;border:1px solid var(--line);border-radius:18px;padding:clamp(10px,3vw,18px)}
.brand img{display:block;width:100%;max-width:420px;height:auto;margin:auto}
h1{font-size:1.65rem;margin:12px 0}
h2{font-size:1.2rem;margin:0}
section{padding:clamp(16px,4vw,24px);border:1px solid var(--line);border-radius:18px;background:white;margin-bottom:16px}
p{margin:6px 0 18px;color:#395463}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}
a{display:flex;align-items:center;min-height:48px;color:#06635f}
section a{padding:10px 12px;justify-content:center;background:#066c68;color:white;font-weight:700;border-radius:12px;text-align:center}
section a:hover{background:#124e50}
a:focus-visible{outline:3px solid #a45309;outline-offset:3px}
</style>
