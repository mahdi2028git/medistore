<script setup>
// Task board retired from user-facing navigation. Records and APIs remain intact.
definePageMeta({layout:'production',path:'/production/team',alias:['/dashboard/planning']})
await navigateTo('/production/register',{replace:true,redirectCode:302})
</script>
<template><p>در حال انتقال به ثبت‌نام کارکنان…</p></template>
