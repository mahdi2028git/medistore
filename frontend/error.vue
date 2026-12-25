<script setup>
defineProps({error:Object})
</script>
<template><main dir="rtl" style="max-width:560px;margin:12vh auto;padding:24px;font:16px/1.8 Tahoma,Arial,sans-serif;color:#254238"><h1>{{error?.statusCode===404?'صفحه پیدا نشد':'باز کردن صفحه ممکن نشد'}}</h1><p>اتصال یا صفحه موقتاً در دسترس نیست. اطلاعات ثبت‌نشده ممکن است با باز کردن دوباره از دست بروند.</p><p><a href="" style="color:#17594c;padding:12px;display:inline-block">تلاش دوباره</a> · <a href="/" style="color:#17594c;padding:12px;display:inline-block">صفحه اصلی</a></p></main></template>
