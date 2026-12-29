<script setup>
import {ref,onMounted} from 'vue'
const pending=ref(null)
let busy=false
async function load(){
 if(busy)return true
 busy=true
 try{
  const result=await $fetch('/api/admin/users',{method:'POST',body:{q:'',filter:'pending',countOnly:true},cache:'no-store',retry:0})
  if(!Number.isSafeInteger(result?.total)||result.total<0)throw Error('count')
  pending.value=result.total
  return true
 }catch{pending.value=null;return false}finally{busy=false}
}
onMounted(load)
useVisibleLiveRefresh(load,{interval:60000,scopes:['accounts']})
</script>
<template>
 <div aria-live="polite" class="enrollment-notice"><a v-if="pending!==null&&pending>0" href="/dashboard?mode=owner&amp;tab=staff&amp;pending=1" class="enrollment-link"><span aria-hidden="true">🔔</span><strong>{{pending.toLocaleString('fa-IR')}} درخواست عضویت در انتظار تأیید</strong><span>بررسی و تعیین نقش ‹</span></a></div>
</template>
<style scoped>
.enrollment-notice:empty{display:none}.enrollment-link{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:10px 12px;min-height:44px;box-sizing:border-box;border:1px solid #e8cf99;background:#fffae9;color:#64470b;border-radius:10px;text-decoration:none;margin:8px 0;font-size:13px}.enrollment-link strong{flex:1}.enrollment-link:focus-visible{outline:2px solid #087b75;outline-offset:2px}
</style>
