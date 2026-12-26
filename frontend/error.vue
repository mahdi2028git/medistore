<script setup>
const props=defineProps({error:Object})
const request=useRequestURL()
// Nuxt's error shell is independently compiled; no external module import.
// The actual owner gateway revalidates the exact allowed return route.
function safeErrorReturn(value){
 if(typeof value!=='string'||value.length>1000)return null
 try{
  const url=new URL(value,'https://meditoos.ir')
  if(url.origin!=='https://meditoos.ir'||!(/^(?:\/production(?:\/|$)|\/dashboard\/(?:production(?:\/|$)|saba-[a-z-]+(?:\/|$)|planning(?:-legacy)?(?:\/|$))|\/surveys(?:\/|$)|\/workshop-daily-report(?:\/|$))/.test(url.pathname)))return null
  const allowed=new Set(['workshop','month','date','source','kind','code','unit','stage','monthly','page','mode','view','model'])
  const q=new URLSearchParams()
  for(const [k,v] of url.searchParams)if(allowed.has(k)&&v.length<=160&&!q.has(k))q.set(k,v)
  return url.pathname+(q.size?'?'+q.toString():'')
 }catch{return null}
}
function productionOwnerLoginHref(value){return '/dashboard?mode=owner&production_return='+encodeURIComponent(value??'/production')}
const productionReturn=computed(()=>{
 const raw=props.error?.url
 const relative=typeof raw==='string'&&raw.startsWith('https://meditoos.ir/')?raw.slice('https://meditoos.ir'.length):raw
 return safeErrorReturn(props.error?.data?.productionReturn)||safeErrorReturn(relative)||safeErrorReturn(request.pathname+request.search)
})
const accessDenied=computed(()=>[401,403].includes(Number(props.error?.statusCode))&&!!productionReturn.value)
</script>
<template><main dir="rtl" style="max-width:560px;margin:12vh auto;padding:24px;font:16px/1.8 Tahoma,Arial,sans-serif;color:#254238"><h1>{{accessDenied?'ورود به تولید':error?.statusCode===404?'صفحه پیدا نشد':'باز کردن صفحه ممکن نشد'}}</h1><template v-if="accessDenied"><p>برای مشاهده تولید باید با حساب مجاز وارد شوید. حساب عادی فروشگاه به اطلاعات تولید دسترسی ندارد.</p><p><a :href="productionOwnerLoginHref(productionReturn)" style="display:inline-block;background:#17665b;color:white;padding:12px 16px;border-radius:8px;text-decoration:none">ورود مدیر اصلی صبا</a> · <a href="/login">ورود حساب کارگاه</a></p></template><p v-else>اتصال یا صفحه موقتاً در دسترس نیست. اطلاعات ثبت‌نشده ممکن است با باز کردن دوباره از دست بروند.</p><p><a href="" style="color:#17594c;padding:12px;display:inline-block">تلاش دوباره</a> · <a href="/" style="color:#17594c;padding:12px;display:inline-block">صفحه اصلی</a></p></main></template>
