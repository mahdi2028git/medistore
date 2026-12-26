<script setup>
import {safeProductionReturn,productionOwnerLoginHref} from './shared/saba-production-login.mjs'
const props=defineProps({error:Object})
const request=useRequestURL()
const productionReturn=computed(()=>{
 const raw=props.error?.url
 const relative=typeof raw==='string'&&raw.startsWith('https://meditoos.ir/')?raw.slice('https://meditoos.ir'.length):raw
 return safeProductionReturn(relative)||safeProductionReturn(request.pathname+request.search)
})
const accessDenied=computed(()=>[401,403].includes(Number(props.error?.statusCode))&&!!productionReturn.value)
</script>
<template><main dir="rtl" style="max-width:560px;margin:12vh auto;padding:24px;font:16px/1.8 Tahoma,Arial,sans-serif;color:#254238"><h1>{{accessDenied?'ورود به تولید':error?.statusCode===404?'صفحه پیدا نشد':'باز کردن صفحه ممکن نشد'}}</h1><template v-if="accessDenied"><p>برای مشاهده تولید باید با حساب مجاز وارد شوید. حساب عادی فروشگاه به اطلاعات تولید دسترسی ندارد.</p><p><a :href="productionOwnerLoginHref(productionReturn)" style="display:inline-block;background:#17665b;color:white;padding:12px 16px;border-radius:8px;text-decoration:none">ورود مدیر اصلی صبا</a> · <a href="/login">ورود حساب کارگاه</a></p></template><p v-else>اتصال یا صفحه موقتاً در دسترس نیست. اطلاعات ثبت‌نشده ممکن است با باز کردن دوباره از دست بروند.</p><p><a href="" style="color:#17594c;padding:12px;display:inline-block">تلاش دوباره</a> · <a href="/" style="color:#17594c;padding:12px;display:inline-block">صفحه اصلی</a></p></main></template>
