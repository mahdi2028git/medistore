<script setup>
import SabaCapacityOverview from '../components/SabaCapacityOverview.vue'
definePageMeta({layout:'production',path:'/production/management',alias:['/dashboard/saba-management']})
useHead({title:'داشبورد مدیریت تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const navScope=ref(null),accessState=ref('checking')
async function loadScope(){
 accessState.value='checking';navScope.value=null
 try{
  const result=await $fetch('/api/planning/saba-dashboard-summary',{query:{access:'1'},cache:'no-store',retry:0})
  if(result?.manager!==true){accessState.value='denied';return}
  navScope.value={manager:true,admin:result.admin===true};accessState.value='ready'
 }catch(e){const code=e?.statusCode??e?.status??e?.response?.status;accessState.value=code===401||code===403?'denied':'error'}
}
onMounted(loadScope)
</script>
<template>
 <main class="manage-saba" dir="rtl">
  <header class="management-header"><small>تولیدیار صبا</small><h1>داشبورد مدیریت تولید</h1><nav v-if="accessState==='ready'" aria-label="دسترسی‌های تولید"><NuxtLink to="/production/report-entry">ثبت تولید امروز</NuxtLink><NuxtLink to="/production">تقویم تولید</NuxtLink><NuxtLink to="/production/reports">گزارش‌ها</NuxtLink><NuxtLink to="/production/targets">تعیین اهداف</NuxtLink></nav></header>
  <p v-if="accessState==='checking'" role="status">بررسی دسترسی…</p>
  <p v-else-if="accessState==='denied'" role="alert">دسترسی مدیر تولید لازم است.</p>
  <p v-else-if="accessState==='error'" role="alert">دریافت اطلاعات ممکن نیست. <button @click="loadScope">تلاش مجدد</button></p>
  <SabaCapacityOverview v-else-if="navScope"/>
  
 </main>
</template>
<style scoped>
.manage-saba{max-width:1220px;margin:auto;padding:clamp(12px,3vw,30px);color:#163a4a}.management-header{background:linear-gradient(120deg,#183d50,#096e6a);color:white;padding:clamp(18px,3vw,32px);border-radius:20px}.management-header h1{font-size:clamp(22px,3vw,32px);margin:7px 0}.management-header p{margin:0 0 16px}.management-header nav,.management-footer nav{display:flex;flex-wrap:wrap;gap:8px}.management-header nav a,.management-footer nav a{display:inline-flex;align-items:center;min-height:44px;padding:8px 13px;border-radius:10px;font-size:13px;font-weight:650;text-decoration:none}.management-header nav a{background:#ffffff19;color:white;border:1px solid #ffffff50}.management-footer{padding:18px;border:1px solid #dce8e7;border-radius:16px;background:#f8fbfa}.management-footer h2{font-size:16px;margin:0 0 12px}.management-footer nav a{background:#edf6f3;color:#075c58}.manage-saba a:focus-visible{outline:2px solid #57c9bc;outline-offset:3px}
</style>
