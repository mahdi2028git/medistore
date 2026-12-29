<script setup>
definePageMeta({layout:'production',key:route=>route.fullPath,alias:['/dashboard/production']})
import {defineAsyncComponent} from 'vue'
import SabaPublicReportCalendars from '../components/SabaPublicReportCalendars.vue'
const SabaMonthly=defineAsyncComponent(()=>import('../components/SabaMonthly.vue'))
const route=useRoute(),access=ref(null),scope=useState('saba-production-layout-scope',()=>({manager:false,admin:false,allowed:[]}))
useHead({title:'تولیدیار صبا | تقویم تولید',meta:[{name:'robots',content:'noindex,nofollow'}]})
const event=useRequestEvent(),publicEntry=useState('production-public-entry',()=>import.meta.server&&event?.context?.productionPublicView===true)
const plannerState=ref(publicEntry.value?'public':'checking'),plannerAccount=ref(null),plannerGoods=ref([]),view=ref('daily')
if(publicEntry.value)scope.value={manager:false,admin:false,allowed:[]}
const workshop=ref(''),initialMonth=typeof route.query.month==='string'?route.query.month:''
let loadEpoch=0
async function loadPlanner(){
 const id=++loadEpoch
 if(plannerState.value!=='public')plannerState.value='checking';access.value=null
 const query=route.query.workshop===undefined?{}:{workshop:route.query.workshop}
 try{
  // Resolve the authenticated workshop with the lightweight access endpoint.
  // Actual/monthly aggregate data and the catalogue must not block the two calendar tabs.
  const verified=await $fetch('/api/planning/saba-internal-calendar',{query:{...query,access:'1'},cache:'no-store',timeout:12000,retry:0})
  if(id!==loadEpoch)return
  if(!verified?.allowed?.includes(verified.workshop))throw Error('scope')
  access.value=verified;publicEntry.value=false;workshop.value=verified.workshop
  scope.value={manager:verified.manager===true,admin:verified.admin===true,staffRoleManager:verified.staffRoleManager===true,staffReadOnly:verified.staffReadOnly===true,staffManagerRole:verified.staffManagerRole??null,allowed:verified.allowed,workshop:verified.workshop}
 }catch(e){if(id!==loadEpoch)return;scope.value={manager:false,admin:false,allowed:[]};const denied=[401,403].includes(e?.statusCode??e?.response?.status);if(denied){publicEntry.value=true;plannerState.value='public'}else if(plannerState.value!=='public')plannerState.value='error';return}
 const snapshot=$fetch('/api/planning/saba-internal-calendar',{query,cache:'no-store',timeout:12000,retry:0}).then(x=>{if(id===loadEpoch&&x?.allowed?.includes(workshop.value)&&x.snapshot)access.value={...access.value,snapshot:x.snapshot}}).catch(()=>{})
 if(!access.value.manager||!access.value.admin){await snapshot;if(id===loadEpoch)plannerState.value='scoped';return}
 plannerState.value='ready';view.value='planner'
 const goods=$fetch('/api/admin/saba-planner-goods',{cache:'no-store',timeout:12000,retry:0}).then(x=>{if(id===loadEpoch&&Array.isArray(x.rows))plannerGoods.value=x.rows.filter(g=>[1,2].includes(g.shop))}).catch(()=>{})
 await Promise.allSettled([snapshot,goods])
}
onMounted(loadPlanner)
</script>
<template>
 <div class="production-page" dir="rtl">
 <SabaPublicReportCalendars v-if="plannerState==='public'" show-panel-link/>
 <main v-else class="prod wide" dir="rtl">
  <header v-if="access" class="calendar-heading"><h1>تقویم تولید و برنامه‌ریزی</h1></header>
  <p v-if="plannerState==='checking'" role="status">در حال دریافت تقویم تولید…</p>
  <div v-else-if="!access" role="alert"><p>دریافت تقویم ممکن نشد؛ دوباره تلاش کنید.</p><button type="button" @click="loadPlanner">تلاش مجدد</button><button type="button" @click="plannerState='public'">ثبت گزارش روزانه</button></div>
  <section v-else-if="plannerState==='ready'">
   <SabaMonthly :catalog="plannerGoods" :snapshot="{jobs:[]}" :account="plannerAccount" :allowed-shops="access.allowed" :status-snapshot="access.snapshot" :initial-shop="workshop" :initial-month="initialMonth" :initial-all="access.manager&&access.allowed.length===2&&!route.query.workshop" :standalone="true" @back="view='planner'"/>
  </section>
  <SabaMonthly v-else :catalog="[]" :snapshot="{jobs:[]}" :account="null" :initial-shop="workshop" :initial-month="initialMonth" :initial-all="access.manager&&access.allowed.length===2&&!route.query.workshop" :standalone="true" :allowed-shops="access.allowed" :status-snapshot="access.snapshot" :public-snapshot="access.snapshot"/>
 </main>
 <footer class="production-download" dir="rtl">
  <a href="/downloads/production.apk" download="saba-production.apk">دانلود اپ اندروید تولیدیار</a>
 </footer>
 </div>
</template>
<style scoped>
.prod{max-width:760px;margin:0 auto;padding:1rem .75rem 3rem;font-family:system-ui,Tahoma,sans-serif;background:#f7f8fa;min-height:100vh;box-sizing:border-box}.prod.wide{width:100%;max-width:1680px;padding-inline:clamp(8px,2vw,28px)}.prod button{margin:8px;min-height:44px;padding:8px 12px}.prod a{color:#17665b}
.production-download{display:flex;justify-content:center;padding:16px 12px 32px;background:#f7f8fa}.production-download a{background:#087b75;color:#fff;text-decoration:none;padding:12px 20px;font-weight:700;border-radius:12px;text-align:center;min-height:44px;box-sizing:border-box}.production-download a:focus-visible{outline:2px solid #087b75;outline-offset:3px}
.calendar-heading h1{font-size:clamp(1.25rem,2.4vw,1.8rem);color:#163d34;margin:0 0 12px}
</style>
