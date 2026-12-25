<script setup>
definePageMeta({key:route=>route.fullPath})
import {computed} from 'vue'
import SabaWorkshopSummary from '../components/SabaWorkshopSummary.vue'
const route=useRoute()
const access=await useRequestFetch()('/api/planning/saba-internal-calendar',{query:route.query.workshop===undefined?{}:{workshop:route.query.workshop},cache:'no-store',retry:0}).catch(()=>{throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})})
const chosenShop=computed(()=>{
 const value=route.query.workshop
 return value==='1'?1:value==='2'?2:access.allowed.length===1?Number(access.allowed[0]):null
})
useHead({link:[{rel:'icon',type:'image/svg+xml',sizes:'any',href:'/saba-surveys.svg?brand=1',tagPriority:'low'}],title:'پرسشنامه‌ها | تولیدیار صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const shownWorkshops=computed(()=>chosenShop.value?[chosenShop.value]:access.allowed.map(Number))
const links=useState('survey-nav',()=>useRequestEvent()?.context.surveyLinks??null)
</script>
<template>
 <main class="hub" dir="rtl">
   <a v-if="links" class="back" :href="links.planner">بازگشت به تولیدیار صبا</a>
   <div class="brand"><img src="/saba-surveys-company-logo.svg" width="1689" height="385" alt="نشان شرکت صبا"></div>
   <h1>پرسشنامه‌ها</h1>
   <section aria-labelledby="daily-workshop-title">
    <h2 id="daily-workshop-title">ثبت گزارش روزانه تولید</h2>
    <p>کارگاه را انتخاب کنید. پس از ورود، تعداد واقعی کار امروز را ثبت کنید؛ گزارش برای بررسی مسئول کارگاه ذخیره می‌شود.</p>
    <div class="choices">
     <a v-for="shop in shownWorkshops" :key="shop" :href="'/workshop-daily-report?workshop='+shop">فرم روزانه کارگاه {{ shop === 1 ? '۱' : '۲' }}</a>
    </div>
   </section>
   <div v-if="!chosenShop" class="choices"><a v-for="shop in shownWorkshops" :key="shop" :href="'/surveys?workshop='+shop">گزارش‌های کارگاه {{shop===1?'۱':'۲'}}</a></div>
   <SabaWorkshopSummary v-if="chosenShop" :shop="chosenShop" :key="'summary-'+chosenShop"/>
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
.choices a{min-height:52px}
section a{padding:10px 12px;justify-content:center;background:#066c68;color:white;font-weight:700;border-radius:12px;text-align:center}
section a:hover{background:#124e50}
a:focus-visible{outline:3px solid #a45309;outline-offset:3px}
</style>
