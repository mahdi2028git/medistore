<script setup>
import OwnerEnrollmentNotice from '../components/OwnerEnrollmentNotice.vue'
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {clearOperatorDrafts} from '../shared/saba-operator-draft.mjs'
import {leaveProductionSession} from '../shared/saba-production-logout.mjs'
const route=useRoute(),event=useRequestEvent()
const empty=()=>({manager:false,admin:false,allowed:[]})
const legacyApp=computed(()=>route.path==='/workshop-daily-report')
const calendar=computed(()=>['/production','/dashboard/production'].includes(route.path.replace(/\/+$/,'')))
const leaving=ref(false),signedOut=ref(false),leaveError=ref('')
const scope=useState('saba-production-layout-scope',()=>empty())
function setScope(value){
 const allowed=Array.isArray(value?.allowed)?value.allowed.filter(w=>['1','2'].includes(w)):[]
 scope.value={manager:value?.manager===true,admin:value?.admin===true,staffRoleManager:value?.staffRoleManager===true,staffReadOnly:value?.staffReadOnly===true,staffManagerRole:value?.staffManagerRole??null,allowed,workshop:allowed.includes(route.query.workshop)?route.query.workshop:allowed.includes(value?.workshop)?value.workshop:allowed[0]}
}
// Use the already-authorized SSR scope. Do not redispatch an internal HTTP
// request or run a second role lookup in the same Worker request.
if(import.meta.server&&event?.context?.internalProductionScope)setScope(event.context.internalProductionScope)
async function loadScope(){
 if(calendar.value||scope.value.allowed.length)return
 try{const workshop=['1','2'].includes(route.query.workshop)?route.query.workshop:undefined;setScope(await $fetch('/api/planning/saba-internal-calendar',{query:{access:'1',...(workshop?{workshop}:{})},cache:'no-store',retry:0}))}
 catch{scope.value=empty()}
}
async function signOut(){
 if(leaving.value||!scope.value.allowed.length)return
 leaving.value=true;leaveError.value=''
 try{await leaveProductionSession($fetch,scope.value);clearOperatorDrafts();signedOut.value=true;scope.value=empty();clearNuxtState('production-public-entry');await nextTick();await navigateTo(legacyApp.value?'/workshop-daily-report':'/production',{external:true,replace:true})}
 catch{leaveError.value='خروج انجام نشد. دوباره تلاش کنید.';leaving.value=false}
}
function refreshRestored(event){if(event.persisted)window.location.reload()}
onMounted(()=>{loadScope();window.addEventListener('pageshow',refreshRestored)})
watch(()=>route.fullPath,()=>{if(scope.value.allowed.length)setScope(scope.value);else loadScope()})
onBeforeUnmount(()=>{scope.value=empty();window.removeEventListener('pageshow',refreshRestored)})
</script>
<template>
 <div class="production-layout" dir="rtl">
  <header v-if="scope?.allowed?.length||scope?.manager" class="production-navigation"><div class="production-heading"><div class="production-brand">تولیدیار صبا</div><button type="button" class="production-logout" :disabled="leaving" @click="signOut">{{leaving?'در حال خروج…':'خروج از حساب'}}</button></div><p v-if="leaveError" role="alert" class="logout-error">{{leaveError}}</p><OwnerEnrollmentNotice v-if="scope.admin&&!legacyApp"/><SabaManagerNav v-if="!legacyApp" :scope="scope" compact/></header>
  <slot v-if="!signedOut"/><p v-else role="status" class="signed-out">از حساب خارج شدید.</p>
  <footer v-if="!legacyApp&&(scope?.allowed?.length||scope?.manager)" class="production-navigation production-footer"><SabaManagerNav :scope="scope" compact mode="footer"/></footer>
 </div>
</template>
<style scoped>
.production-layout{min-height:100vh;min-width:0;background:#f7f8fa}.production-navigation{max-width:1180px;margin:0 auto;padding:10px 12px;box-sizing:border-box;background:#fff;border-bottom:1px solid #dce8e7;position:relative;z-index:25}.production-brand{font-size:15px;font-weight:750;color:#164b4b;padding:3px 0}.production-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.production-logout{font:inherit;font-size:13px;font-weight:650;min-height:44px;padding:8px 14px;border:1px solid #d6e0de;border-radius:10px;color:#234957;background:#fff;cursor:pointer;white-space:nowrap}.production-logout:focus-visible{outline:2px solid #16837b;outline-offset:2px}.production-logout:disabled{opacity:.55;cursor:wait}.signed-out{margin:20px auto;text-align:center;color:#164b4b}.logout-error{color:#9e4437;font-size:13px;margin:6px 0}.production-footer{border-top:1px solid #dce8e7;border-bottom:0;z-index:1}.production-navigation :deep(.nav-footer){margin:0}@media(max-width:700px){.production-navigation{padding:8px 10px}.production-brand{font-size:14px}}
</style>
