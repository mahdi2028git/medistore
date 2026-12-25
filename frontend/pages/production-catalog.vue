<script setup>
import Storefront from '../components/Storefront.vue'
import {additionalProductBySlug} from '../shared/saba-additional-public-catalog.mjs'
const route=useRoute()
useHead(()=>({title:(additionalProductBySlug(route.query.model)?.name||'سایر محصولات تولیدی صبا')+' | مدیتوس',meta:[{name:'description',content:'برگه معرفی اولیه مدل‌های تولیدی صبا؛ فقط مشاهده اطلاعات و نیازمند تکمیل مشخصات نهایی.'}]}))
</script>
<template><Storefront view="additional-catalog"/></template>
