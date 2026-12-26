<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
const route=useRoute(),request=useRequestFetch()
const empty=()=>({manager:false,admin:false,allowed:[]})
const legacyApp=computed(()=>route.path==='/workshop-daily-report')
const {data:scope}=await useAsyncData('saba-production-layout-scope',async()=>{
 const workshop=typeof route.query.workshop==='string'&&['1','2'].includes(route.query.workshop)?route.query.workshop:undefined
 try{return await request('/api/planning/saba-internal-calendar',{query:{access:'1',...(workshop?{workshop}:{})},cache:'no-store',retry:0})}
 catch{return empty()}
},{default:empty,watch:[()=>route.fullPath]})
</script>
<template>
 <div class="production-layout" dir="rtl">
  <header v-if="!legacyApp&&(scope?.allowed?.length||scope?.manager)" class="production-navigation"><div class="production-brand">تولیدیار صبا</div><SabaManagerNav :scope="scope" compact/></header>
  <slot/>
  <footer v-if="!legacyApp&&(scope?.allowed?.length||scope?.manager)" class="production-navigation production-footer"><SabaManagerNav :scope="scope" compact mode="footer"/></footer>
 </div>
</template>
<style scoped>
.production-layout{min-height:100vh;min-width:0;background:#f7f8fa}.production-navigation{max-width:1180px;margin:0 auto;padding:10px 12px;box-sizing:border-box;background:#fff;border-bottom:1px solid #dce8e7;position:relative;z-index:25}.production-brand{font-size:15px;font-weight:750;color:#164b4b;padding:3px 0}.production-footer{border-top:1px solid #dce8e7;border-bottom:0;z-index:1}.production-navigation :deep(.nav-footer){margin:0}@media(max-width:700px){.production-navigation{padding:8px 10px}.production-brand{font-size:14px}}
</style>
