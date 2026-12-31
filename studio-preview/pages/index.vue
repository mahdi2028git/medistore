<script setup lang="ts">
const { data: page } = await useAsyncData('raw-studio-sample',()=>queryCollection('pages').path('/').first())
</script>
<template>
  <main style="max-width:700px;margin:48px auto;padding:24px;font:16px/1.9 system-ui,sans-serif">
    <ContentRenderer v-if="page" :value="page" />
    <p v-else>Preview content is not available.</p>
  </main>
</template>
