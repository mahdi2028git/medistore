<script setup>
import {solar} from '../shared/saba-survey.mjs'
import SabaMonthly from '../components/SabaMonthly.vue'
import {publicCalendarSnapshot} from '../shared/saba-public-calendar-snapshot.mjs'
useHead({title:'تولیدیار صبا | تقویم تولید',meta:[{name:'robots',content:'noindex,nofollow'}]})
const plannerState=ref('checking'),plannerAccount=ref(null),plannerGoods=ref([]),view=ref('daily')
const route=useRoute(),workshop=ref(['1','2'].includes(route.query.workshop)?route.query.workshop:'1'),initialDate=solar(typeof route.query.date==='string'?route.query.date:'')
async function loadPlanner(){
 plannerState.value='checking'
 try{
  const session=await $fetch('/api/admin/session',{cache:'no-store',retry:0})
  if(session?.role!=='admin'){plannerState.value='denied';return}
  if(typeof session.sabaDraftId==='string')plannerAccount.value=session.sabaDraftId
  const data=await $fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})
  plannerGoods.value=data.rows.filter(g=>[1,2].includes(g.shop))
  if(!plannerGoods.value.length){plannerState.value='error';return}
  plannerState.value='ready';view.value='planner'
 }catch{plannerState.value='denied'}
}
onMounted(loadPlanner)
</script>
<template>
 <main class="prod wide" dir="rtl">
  <nav class="tabs" aria-label="تولید و برنامه"><a href="/surveys">فرم گزارش کارگاه‌ها</a></nav>
  <section v-if="plannerState==='ready'">
   <SabaMonthly :catalog="plannerGoods" :snapshot="{jobs:[]}" :account="plannerAccount" :initial-shop="workshop" :initial-date="initialDate" :standalone="true" @back="view='planner'"/>
  </section>
  <SabaMonthly v-else :catalog="[]" :snapshot="{jobs:[]}" :account="null" :initial-shop="workshop" :initial-date="initialDate" :standalone="true" :public-snapshot="publicCalendarSnapshot"/>
 </main>
</template>
<style scoped>
.prod{max-width:760px;margin:0 auto;padding:1rem .75rem 3rem;font-family:system-ui,Tahoma,sans-serif;background:#f7f8fa;min-height:100vh;box-sizing:border-box}.prod.wide{max-width:1180px}.tabs{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}.tabs a{box-sizing:border-box;min-height:44px;background:#e6eeef;color:#15454c;text-decoration:none;padding:9px 13px;border-radius:10px}
</style>
