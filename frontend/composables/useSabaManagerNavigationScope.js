export function useSabaManagerNavigationScope(enabled=true){
 const scope=ref(null)
 let alive=true
 onMounted(async()=>{
  if(!enabled)return
  try{
   const result=await $fetch('/api/planning/saba-dashboard-summary',{query:{access:'1'},cache:'no-store',retry:0})
   if(alive&&result?.manager===true)scope.value={manager:true,admin:result.admin===true}
  }catch{}
 })
 onBeforeUnmount(()=>{alive=false;scope.value=null})
 return scope
}
