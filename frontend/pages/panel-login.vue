<script setup>
import Storefront from '../components/Storefront.vue'
definePageMeta({layout:false})
useSeoMeta({title:'ورود به پنل | مدیتوس',robots:'noindex, nofollow'})
useHead({meta:[{name:'referrer',content:'no-referrer'}]})
</script>
<template><Storefront view="login" panel-mode /></template>
