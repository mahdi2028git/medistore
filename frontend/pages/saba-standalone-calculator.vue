<script setup>
definePageMeta({layout:'production',path:'/production/calculator'})
useHead({title:'ماشین حساب تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute()
const source=computed(()=>'/production/calculator-app/'+(['#calc','#estimate'].includes(route.hash)?route.hash:''))
</script>
<template><main class="production-calculator" dir="rtl"><h1>ماشین حساب تولید صبا</h1><iframe :src="source" title="ماشین حساب مستقل تولید صبا"/></main></template>
<style scoped>.production-calculator{max-width:1180px;padding:12px;margin:auto;box-sizing:border-box}.production-calculator h1{font-size:20px;margin:6px 0 12px}.production-calculator iframe{display:block;width:100%;height:84vh;min-height:540px;border:1px solid #d5e7e4;border-radius:10px;box-sizing:border-box;background:white}</style>
