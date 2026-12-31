<script setup lang="ts">
const route = useRoute()
const { data: page } = await useAsyncData(()=>'studio-content:'+route.path,()=>queryCollection('pages').path(route.path).first())
</script>
<template>
  <main class="studio-preview-content" lang="fa" dir="rtl">
    <ContentRenderer v-if="page" :value="page" />
    <p v-else>محتوای پیش‌نمایش در دسترس نیست.</p>
  </main>
</template>
<style scoped>
/* Only the content preview; the official Studio web component stays untouched. */
.studio-preview-content {
  box-sizing: border-box;
  width: 100%;
  max-width: 700px;
  min-width: 0;
  margin: clamp(12px, 4vw, 48px) auto;
  padding: clamp(10px, 3vw, 24px);
  font: 16px/1.9 system-ui, sans-serif;
  overflow-wrap: anywhere;
  text-align: start;
}
.studio-preview-content :deep([data-meditoos-component]) { min-width: 0; max-width: 100%; }
.studio-preview-content :deep(img) { max-width: 100%; }
.studio-preview-content :deep(h1) { font-size: clamp(18px, 4vw, 28px); }
.studio-preview-content :deep(h2) { font-size: clamp(16px, 3vw, 22px); }
/* Studio's desktop split pane leaves no readable preview on a phone.
   Let the official editor occupy the phone; closing it reveals the preview. */
@media (max-width: 700px) {
  :global(body[data-studio-active="true"]) .studio-preview-content { display: none; }
}
</style>
