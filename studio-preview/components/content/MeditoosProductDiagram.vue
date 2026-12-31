<script setup lang="ts">
import ProductDiagram from '../../../frontend/components/ProductDiagram.vue'
const props = withDefaults(defineProps<{ productId?: number; name?: string; compact?: boolean }>(), {
  productId: 2079195, name: 'گان جراح', compact: false
})
const product = computed(() => ({ id: props.productId, name: props.name }))
</script>

<template>
  <div data-meditoos-component="product-diagram" dir="rtl">
    <ProductDiagram :product="product" :compact="compact" />
  </div>
</template>
