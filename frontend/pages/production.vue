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
async function loadPlanner(){
 if(plannerState.value!=='public')plannerState.value='checking';access.value=null
 // SSR middleware already verifies the user. Load actual calendar data only
 // in the browser so the free Worker need not render/serialize it twice.
 try{
  const verified=await $fetch('/api/planning/saba-internal-calendar',{query:route.query.workshop===undefined?{}:{workshop:route.query.workshop},cache:'no-store',retry:0})
  if(!verified?.allowed?.includes(verified.workshop)||!verified.snapshot)throw Error('scope')
  access.value=verified;publicEntry.value=false;workshop.value=verified.workshop
  scope.value={manager:verified.manager===true,admin:verified.admin===true,staffRoleManager:verified.staffRoleManager===true,staffReadOnly:verified.staffReadOnly===true,staffManagerRole:verified.staffManagerRole??null,allowed:verified.allowed,workshop:verified.workshop}
 }catch(e){scope.value={manager:false,admin:false,allowed:[]};const denied=[401,403].includes(e?.statusCode??e?.response?.status);if(denied){publicEntry.value=true;plannerState.value='public'}else if(plannerState.value!=='public')plannerState.value='error';return}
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
 <div class="production-page" dir="rtl">
 <SabaPublicReportCalendars v-if="plannerState==='public'" show-panel-link/>
 <main v-else class="prod wide" dir="rtl">
  <header v-if="access" class="production-overview">
   <div class="overview-copy"><small>تولیدیار صبا</small><h1>برنامه و گزارش تولید</h1><p>تقویم را انتخاب کنید تا برنامه و تولید ثبت‌شده همان روز را ببینید.</p></div>
   <nav class="overview-actions" aria-label="دسترسی‌های تولید"><NuxtLink :to="{path:'/production/reports',query:{workshop:workshop||access.workshop}}"><strong>گزارش‌ها</strong><small>تولید و وضعیت سپیدار</small></NuxtLink><NuxtLink :to="{path:'/production/workshop-report',query:{workshop:workshop||access.workshop}}"><strong>ثبت گزارش</strong><small>ثبت تولید امروز</small></NuxtLink><NuxtLink v-if="access.manager" :to="{path:'/production/targets',query:{workshop:workshop||access.workshop}}"><strong>اهداف تولید</strong><small>تعیین هدف و برنامه</small></NuxtLink></nav>
  </header>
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
.production-overview{display:flex;align-items:center;justify-content:space-between;gap:clamp(12px,2vw,24px);padding:clamp(16px,2.4vw,28px);margin:0 0 16px;border:1px solid #d6e8df;border-radius:20px;background:linear-gradient(125deg,#ffffff,#f0faf6);color:#163d34;box-shadow:0 5px 16px #163d3410}.overview-copy small{color:#17745e;font-weight:700}.overview-copy h1{font-size:clamp(1.3rem,2.6vw,1.8rem);margin:.35rem 0}.overview-copy p{font-size:.9rem;color:#537369;margin:0}.overview-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-width:620px;width:100%}.overview-actions a{display:grid;gap:4px;padding:12px;border:1px solid #cfe4da;background:#fff;border-radius:13px;text-decoration:none;min-height:44px;color:#206452;box-shadow:0 2px 6px #173a3010}.overview-actions a small{font-size:.75rem;color:#58766b}.overview-actions a:hover,.overview-actions a:focus-visible{border-color:#16866e;outline:2px solid #16866e;outline-offset:2px}@media(max-width:720px){.production-overview{align-items:stretch;flex-direction:column}.overview-actions{grid-template-columns:repeat(auto-fit,minmax(85px,1fr));max-width:none}.overview-actions a{padding:9px}.overview-copy p{font-size:.83rem}}
</style>
