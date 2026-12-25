<script setup>
import SabaCapacityOverview from '../components/SabaCapacityOverview.vue'
definePageMeta({path:'/dashboard/saba-management'})
useHead({title:'داشبورد مدیریت تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
useResponseHeader('cache-control').value='private, no-store'
const state=await useRequestFetch()('/api/planning/saba-dashboard-summary',{cache:'no-store',retry:0}).catch(e=>{throw createError({statusCode:e?.statusCode===403?403:503,statusMessage:e?.statusCode===403?'دسترسی مدیر تولید لازم است':'اطلاعات در دسترس نیست'})})
const links=[
 {name:'تقویم کارگاه ۱',href:'/production?workshop=1'},{name:'تقویم کارگاه ۲',href:'/production?workshop=2'},
 {name:'هدف تولید کالاها',href:'/dashboard/saba-product-targets'},{name:'ظرفیت ساعتی تولید',href:'/dashboard/saba-hourly-capacity'},
 {name:'شبیه‌سازی هزینه و زمان تولید',href:'/dashboard/saba-production-cost'},
 {name:'تنظیمات برنامه',href:'/dashboard/saba-production-settings'},{name:'ثبت گزارش تولید',href:'/surveys'},
 {name:'میز کار تیمی صبا',href:'/dashboard/planning'},...(state.admin?[{name:'پنل مدیریت',href:'/dashboard'},{name:'گزارش ظرفیت و منابع',href:'/dashboard/saba-capacity-report'},{name:'سفارش‌های مشتری',href:'/dashboard/saba-customer-production-orders'}]:[{name:'عملکرد واقعی و برنامه',href:'/dashboard/saba-production-review'},{name:'گردش انبار و برنامه ده‌روزه',href:'/dashboard/saba-flow-review'}])
]
</script>
<template>
 <main class="manage-saba" dir="rtl">
  <header class="management-header"><small>توسعه تجهیز صبا</small><h1>داشبورد مدیریت تولید</h1><p>ظرفیت، عملکرد و برنامه کارگاه‌ها در یک نگاه</p><nav aria-label="دسترسی سریع مدیریت تولید"><a v-for="l in links" :key="l.href" :href="l.href">{{l.name}}</a></nav></header>
  <SabaCapacityOverview :initial="state"/>
  <footer class="management-footer"><h2>ابزارهای برنامه‌ریزی و تولید</h2><nav aria-label="پیوندهای مدیریت تولید"><a v-for="l in links" :key="l.href" :href="l.href">{{l.name}}</a></nav></footer>
 </main>
</template>
<style scoped>
.manage-saba{max-width:1220px;margin:auto;padding:clamp(12px,3vw,30px);color:#163a4a}.management-header{background:linear-gradient(120deg,#183d50,#096e6a);color:white;padding:clamp(18px,3vw,32px);border-radius:20px}.management-header h1{font-size:clamp(22px,3vw,32px);margin:7px 0}.management-header p{margin:0 0 16px}.management-header nav,.management-footer nav{display:flex;flex-wrap:wrap;gap:8px}.management-header nav a,.management-footer nav a{display:inline-flex;align-items:center;min-height:44px;padding:8px 13px;border-radius:10px;font-size:13px;font-weight:650;text-decoration:none}.management-header nav a{background:#ffffff19;color:white;border:1px solid #ffffff50}.management-footer{padding:18px;border:1px solid #dce8e7;border-radius:16px;background:#f8fbfa}.management-footer h2{font-size:16px;margin:0 0 12px}.management-footer nav a{background:#edf6f3;color:#075c58}.manage-saba a:focus-visible{outline:2px solid #57c9bc;outline-offset:3px}
</style>
