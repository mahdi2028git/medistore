<script setup lang="ts">
import AdditionalProductionCatalog from '../../../frontend/components/AdditionalProductionCatalog.vue'
const props = withDefaults(defineProps<{ query?: string; compact?: boolean; detailSlug?: string }>(), { query:'', compact:true, detailSlug:'' })
</script>
<template>
  <div data-meditoos-component="additional-catalog" dir="rtl"><AdditionalProductionCatalog :query="props.query" :compact="props.compact" :detail-slug="props.detailSlug" /></div>
</template>
