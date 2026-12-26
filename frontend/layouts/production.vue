<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
const route=useRoute(),event=useRequestEvent()
const empty=()=>({manager:false,admin:false,allowed:[]})
const legacyApp=computed(()=>route.path==='/workshop-daily-report')
const calendar=computed(()=>['/production','/dashboard/production'].includes(route.path.replace(/\/+$/,'')))
const scope=useState('saba-production-layout-scope',()=>empty())
function setScope(value){
 const allowed=Array.isArray(value?.allowed)?value.allowed.filter(w=>['1','2'].includes(w)):[]
 scope.value={manager:value?.manager===true,admin:value?.admin===true,staffRoleManager:value?.staffRoleManager===true,staffReadOnly:value?.staffReadOnly===true,staffManagerRole:value?.staffManagerRole??null,allowed,workshop:allowed.includes(route.query.workshop)?route.query.workshop:allowed.includes(value?.workshop)?value.workshop:allowed[0]}
}
// Use the already-authorized SSR scope. Do not redispatch an internal HTTP
// request or run a second role lookup in the same Worker request.
if(import.meta.server&&event?.context?.internalProductionScope)setScope(event.context.internalProductionScope)
async function loadScope(){
 if(legacyApp.value||calendar.value||scope.value.allowed.length)return
 try{const workshop=['1','2'].includes(route.query.workshop)?route.query.workshop:undefined;setScope(await $fetch('/api/planning/saba-internal-calendar',{query:{access:'1',...(workshop?{workshop}:{})},cache:'no-store',retry:0}))}
 catch{scope.value=empty()}
}
onMounted(loadScope)
watch(()=>route.fullPath,()=>{if(scope.value.allowed.length)setScope(scope.value);else loadScope()})
onBeforeUnmount(()=>{scope.value=empty()})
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
