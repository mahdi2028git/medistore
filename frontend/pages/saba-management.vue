<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
import SabaCapacityOverview from '../components/SabaCapacityOverview.vue'
definePageMeta({path:'/dashboard/saba-management'})
useHead({title:'داشبورد مدیریت تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
useResponseHeader('cache-control').value='private, no-store'
const serverScope=useRequestEvent()?.context.internalProductionScope
const state=await useRequestFetch()('/api/planning/saba-dashboard-summary',{cache:'no-store',retry:0}).catch(e=>{const code=e?.statusCode??e?.status??e?.response?.status;const denied=code===401||code===403;if(!denied&&serverScope?.manager===true)return null;throw createError({statusCode:denied?403:503,statusMessage:denied?'دسترسی مدیر تولید لازم است':'اطلاعات در دسترس نیست'})})
const navScope={manager:state!==null||serverScope?.manager===true,admin:state?.admin===true||serverScope?.admin===true}
</script>
<template>
 <main class="manage-saba" dir="rtl">
  <header class="management-header"><small>توسعه تجهیز صبا</small><h1>داشبورد مدیریت تولید</h1><SabaManagerNav :scope="navScope"/></header>
  <SabaCapacityOverview :initial="state"/>
  <footer class="management-footer"><h2>نقشه پنل</h2><SabaManagerNav :scope="navScope" mode="footer"/></footer>
 </main>
</template>
<style scoped>
.manage-saba{max-width:1220px;margin:auto;padding:clamp(12px,3vw,30px);color:#163a4a}.management-header{background:linear-gradient(120deg,#183d50,#096e6a);color:white;padding:clamp(18px,3vw,32px);border-radius:20px}.management-header h1{font-size:clamp(22px,3vw,32px);margin:7px 0}.management-header p{margin:0 0 16px}.management-header nav,.management-footer nav{display:flex;flex-wrap:wrap;gap:8px}.management-header nav a,.management-footer nav a{display:inline-flex;align-items:center;min-height:44px;padding:8px 13px;border-radius:10px;font-size:13px;font-weight:650;text-decoration:none}.management-header nav a{background:#ffffff19;color:white;border:1px solid #ffffff50}.management-footer{padding:18px;border:1px solid #dce8e7;border-radius:16px;background:#f8fbfa}.management-footer h2{font-size:16px;margin:0 0 12px}.management-footer nav a{background:#edf6f3;color:#075c58}.manage-saba a:focus-visible{outline:2px solid #57c9bc;outline-offset:3px}
</style>
