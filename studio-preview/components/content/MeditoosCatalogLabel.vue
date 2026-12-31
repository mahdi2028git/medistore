<script setup lang="ts">
import CatalogLabelVisual from '../../../frontend/components/CatalogLabelVisual.vue'
const props = withDefaults(defineProps<{ productId?: number; name?: string; group?: string; compact?: boolean }>(), {
  productId: 2079195, name: 'گان جراح', group: 'پوشاک جراحی', compact: false
})
const product = computed(() => ({ id: props.productId, name: props.name, group: props.group }))
</script>

<template>
  <div data-meditoos-component="catalog-label" dir="rtl">
    <CatalogLabelVisual :product="product" :compact="compact" />
  </div>
</template>
