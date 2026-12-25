<script setup>
import {ref,onMounted} from 'vue'
import SabaMonthly from '../components/SabaMonthly.vue'
definePageMeta({path:'/dashboard/saba-production-settings'})
useHead({title:'تنظیمات برنامه تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const selectedWorkshop=useRoute().query.workshop==='2'?'2':'1',initialMonth=typeof useRoute().query.month==='string'?useRoute().query.month:''
const state=ref('checking'),account=ref(null),catalog=ref([])
async function load(){
 state.value='checking'
 try{const session=await $fetch('/api/admin/session',{cache:'no-store',retry:0});if(session?.role!=='admin'){state.value='denied';return}
  if(typeof session.sabaDraftId==='string')account.value=session.sabaDraftId
  const result=await $fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})
  catalog.value=result.rows.filter(g=>[1,2].includes(g.shop))
  state.value=catalog.value.length?'ready':'error'
 }catch{state.value='denied'}
}
onMounted(load)
</script>
<template>
 <main class="settings-page" dir="rtl">
  <nav><NuxtLink to="/dashboard">بازگشت به مدیریت</NuxtLink><NuxtLink to="/production">مشاهده برنامه تولید</NuxtLink><NuxtLink to="/dashboard/saba-product-targets">هدف تولید کالاها</NuxtLink><NuxtLink :to="{path:'/dashboard/saba-hourly-capacity',query:{workshop:selectedWorkshop,...(initialMonth?{month:initialMonth}:{})}}">ظرفیت ساعتی تولید</NuxtLink></nav>
  <h1>تنظیمات برنامه تولید</h1>
  <p>ماه و کارگاه را انتخاب کنید. تنظیمات تأییدشده برای همین ماه و کارگاه ذخیره می‌شوند.</p>
  <SabaMonthly v-if="state==='ready'" :catalog="catalog" :snapshot="{jobs:[]}" :account="account" :initial-shop="selectedWorkshop" :initial-month="initialMonth" :standalone="true" :settings-mode="true"/>
  <p v-else-if="state==='checking'" role="status">بررسی دسترسی مدیریت…</p>
  <p v-else-if="state==='error'">فهرست تولید دریافت نشد. <button @click="load">تلاش مجدد</button></p>
  <p v-else>دسترسی مدیر لازم است.</p>
 </main>
</template>
<style scoped>
.settings-page{max-width:1180px;padding:clamp(12px,3vw,26px);margin:auto;color:#163f3f}.settings-page nav{display:flex;gap:12px;flex-wrap:wrap}.settings-page nav a{color:#17665c;padding:9px 12px;border:1px solid #d5e7e2;border-radius:10px;min-height:44px;text-decoration:none}.settings-page h1{font-size:1.55rem;margin:14px 0 4px}.settings-page>p{margin:4px 0 14px;color:#57716d}
</style>
