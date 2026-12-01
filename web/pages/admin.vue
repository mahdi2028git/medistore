<script setup>
const orders=ref([]),message=ref('برای مشاهده سفارش‌ها باید با حساب مدیر وارد شوید.')
async function load(){try{orders.value=await $fetch('/api/admin/orders');message.value=orders.value.length+' سفارش'}catch(e){message.value=e.data?.message||'دسترسی مدیر لازم است'}}
</script>
<template><header><nav><NuxtLink to="/">بازگشت به فروشگاه</NuxtLink><strong>مدیریت مدی‌طوس</strong></nav></header><main><section><h1>سفارش‌های مشتریان</h1><button @click="load">دریافت سفارش‌ها</button><p role="status">{{message}}</p><article v-for="o in orders" :key="o.id"><strong>{{o.name}}</strong> — {{o.email}}<p>کد: {{o.id}} | وضعیت: {{o.status}} | تاریخ: {{o.created_at}}</p></article></section><section><h2>مدیریت آیمد</h2><a href="https://github.com/mahdi2028git/imed-manager" target="_blank" rel="noopener">پروژه IMED Manager</a></section></main></template>
