<script setup>
definePageMeta({layout:'production',key:route=>route.fullPath,alias:['/dashboard/production']})
import {defineAsyncComponent} from 'vue'
import {productionOwnerLoginHref} from '../shared/saba-production-login.mjs'
const SabaMonthly=defineAsyncComponent(()=>import('../components/SabaMonthly.vue'))
const route=useRoute(),access=ref(null),scope=useState('saba-production-layout-scope',()=>({manager:false,admin:false,allowed:[]}))
useHead({title:'تولیدیار صبا | تقویم تولید',meta:[{name:'robots',content:'noindex,nofollow'}]})
const plannerState=ref('checking'),plannerAccount=ref(null),plannerGoods=ref([]),view=ref('daily')
const workshop=ref(''),initialMonth=typeof route.query.month==='string'?route.query.month:''
async function loadPlanner(){
 plannerState.value='checking';access.value=null
 // SSR middleware already verifies the user. Load actual calendar data only
 // in the browser so the free Worker need not render/serialize it twice.
 try{
  const verified=await $fetch('/api/planning/saba-internal-calendar',{query:route.query.workshop===undefined?{}:{workshop:route.query.workshop},cache:'no-store',retry:0})
  if(!verified?.allowed?.includes(verified.workshop)||!verified.snapshot)throw Error('scope')
  access.value=verified;workshop.value=verified.workshop
  scope.value={manager:verified.manager===true,admin:verified.admin===true,staffRoleManager:verified.staffRoleManager===true,staffReadOnly:verified.staffReadOnly===true,staffManagerRole:verified.staffManagerRole??null,allowed:verified.allowed,workshop:verified.workshop}
 }catch(e){scope.value={manager:false,admin:false,allowed:[]};plannerState.value=[401,403].includes(e?.statusCode??e?.response?.status)?'denied':'error';return}
 if(!access.value.manager||!access.value.admin){plannerState.value='scoped';return}
 try{
  const data=await $fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})
  plannerGoods.value=data.rows.filter(g=>[1,2].includes(g.shop))
  if(!plannerGoods.value.length){plannerState.value='scoped';return}
  plannerState.value='ready';view.value='planner'
 }catch{plannerState.value='scoped'}
}
onMounted(loadPlanner)
</script>
<template>
 <main class="prod wide" dir="rtl">
  <p v-if="plannerState==='checking'" role="status">در حال دریافت تقویم تولید…</p>
  <div v-else-if="!access" role="alert"><p>{{plannerState==='denied'?'ورود به حساب مجاز تولید لازم است.':'دریافت تقویم ممکن نشد؛ دوباره تلاش کنید.'}}</p><a v-if="plannerState==='denied'" :href="productionOwnerLoginHref(route.fullPath)">ورود مدیر اصلی صبا</a><button type="button" @click="loadPlanner">تلاش مجدد</button></div>
  <section v-else-if="plannerState==='ready'">
   <SabaMonthly :catalog="plannerGoods" :snapshot="{jobs:[]}" :account="plannerAccount" :allowed-shops="access.allowed" :status-snapshot="access.snapshot" :initial-shop="workshop" :initial-month="initialMonth" :standalone="true" @back="view='planner'"/>
  </section>
  <SabaMonthly v-else :catalog="[]" :snapshot="{jobs:[]}" :account="null" :initial-shop="workshop" :initial-month="initialMonth" :standalone="true" :allowed-shops="access.allowed" :status-snapshot="access.snapshot" :public-snapshot="access.snapshot"/>
 </main>
</template>
<style scoped>
.prod{max-width:760px;margin:0 auto;padding:1rem .75rem 3rem;font-family:system-ui,Tahoma,sans-serif;background:#f7f8fa;min-height:100vh;box-sizing:border-box}.prod.wide{width:100%;max-width:1680px;padding-inline:clamp(8px,2vw,28px)}.prod button{margin:8px;min-height:44px;padding:8px 12px}.prod a{color:#17665b}
</style>
