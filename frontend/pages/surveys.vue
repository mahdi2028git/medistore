<script setup>
import {computed} from 'vue'
import SabaWorkshopSummary from '../components/SabaWorkshopSummary.vue'
import SabaDailySend from '../components/SabaDailySend.vue'
const route=useRoute()
const chosenShop=computed(()=>{
 const value=route.query.workshop
 return value==='1'?1:value==='2'?2:null
})
function backToList(){
 window.location.replace('/surveys')
}
useHead({link:[{rel:'icon',type:'image/svg+xml',sizes:'any',href:'/saba-surveys.svg?brand=1',tagPriority:'low'}],title:'پرسشنامه‌ها | تولیدیار صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const googleLinks=useState('saba-public-google-links',()=>useRequestEvent()?.context.publicWorkshopLinks??[])
const shownGoogleLinks=computed(()=>chosenShop.value ? googleLinks.value.filter(link=>chosenShop.value === link.workshop) : googleLinks.value)
const links=useState('survey-nav',()=>useRequestEvent()?.context.surveyLinks??null)
</script>
<template>
 <main class="hub" dir="rtl">
   <a v-if="links" class="back" :href="links.planner">بازگشت به تولیدیار صبا</a>
   <div class="brand"><img src="/saba-surveys-company-logo.svg" width="1689" height="385" alt="نشان شرکت صبا"></div>
   <h1>پرسشنامه‌ها</h1>
   <section v-if="shownGoogleLinks.length" aria-labelledby="google-workshop-title">
    <h2 id="google-workshop-title">پرسشنامهٔ گوگل کارگاه‌ها</h2>
    <p>کارگاه را انتخاب کنید تا فرم گزارش روزانهٔ گوگل باز شود. برای جلوگیری از ثبت تکراری، گزارش را فقط در یکی از فرم‌ها بفرستید.</p>
    <div class="choices">
     <a v-for="link in shownGoogleLinks" :key="link.workshop" :href="link.url" rel="noreferrer">فرم گوگل کارگاه {{ link.workshop === 1 ? '۱' : '۲' }}</a>
    </div>
   </section>
   <section v-if="chosenShop"><h2>فرم ساده گزارش روزانه</h2><NuxtLink :to="{path:'/dashboard/saba-daily-report',query:{workshop:String(chosenShop)}}">ثبت گزارش این کارگاه</NuxtLink></section>
   <SabaWorkshopSummary v-if="chosenShop" :shop="chosenShop" :key="'summary-'+chosenShop"/>
   <SabaDailySend v-if="chosenShop" :key="chosenShop" :shop="chosenShop" @back="backToList"/>
   <template v-else>
   <section>
    <h2>ثبت گزارش روزانه در مدیتوس</h2>
    <div class="choices"><a href="/dashboard/saba-daily-report">ثبت گزارش روزانه · انتخاب انبار / ایستگاه</a></div>
    <p>فرم یکپارچه برای اعضای فعال صبا؛ فقط یکی از فرم گوگل یا فرم سایت را برای هر گزارش استفاده کنید.</p>
    <p>فرم‌های سادهٔ قبلی کارگاه‌ها نیز برای ادامهٔ گزارش‌های قبلی در دسترس‌اند. گزارش یکسان را دوباره ثبت نکنید.</p>
    <p>ارسال بدون ورود است. گزارش پس از بررسی مدیر قابل استفاده خواهد بود.</p>
    <div class="choices">
     <a href="/surveys?workshop=1">گزارش کارگاه ۱</a>
     <a href="/surveys?workshop=2">گزارش کارگاه ۲</a>
    </div>
    <p v-if="links">دفتر داخلی کارگاه‌ها</p>
    <div v-if="links" class="choices">
     <a :href="links.first">فرم روزانه کارگاه ۱</a>
     <a :href="links.second">فرم روزانه کارگاه ۲</a>
    </div>
   </section>
   <section>
    <h2>برنامهٔ ماهانه</h2>
    <p>در شش گام، از انتخاب ماه و کارگاه تا بررسی ظرفیت و چاپ برنامه پیش بروید.</p>
    <a v-if="links" :href="links.month">دریافت برنامهٔ ماهانه</a>
   </section>
   <div v-if="!links" class="login">
    <p>برای تدوین برنامهٔ ماهانه و دیدن گزارش‌های داخلی، از منوی «تولید و کارگاه» در پنل، «پرسشنامه‌ها» را انتخاب کنید.</p>
    <a href="/dashboard">ورود به پنل</a>
   </div>
   </template>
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
section a,.login a{padding:10px 12px;justify-content:center;background:#066c68;color:white;font-weight:700;border-radius:12px;text-align:center}
section a:hover,.login a:hover{background:#124e50}
a:focus-visible{outline:3px solid #a45309;outline-offset:3px}
</style>
