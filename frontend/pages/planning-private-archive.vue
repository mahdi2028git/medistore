<script setup>
// Historical task data is retained; there is no active task-board UI.
definePageMeta({layout:'production',path:'/production/team-archive',alias:['/dashboard/planning-legacy']})
await navigateTo('/production/register',{replace:true,redirectCode:302})
</script>
<template><p>در حال انتقال…</p></template>
