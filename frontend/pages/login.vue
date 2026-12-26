<script setup>
import Storefront from '../components/Storefront.vue'
// Old enrollment links and recovery pages remain compatible, but the panel
// uses its own entry page rather than a customer registration link.
const route=useRoute()
if(route.query.next==='production-register')await navigateTo('/panel-login',{replace:true,redirectCode:302})
</script>
<template><Storefront view="login" /></template>
