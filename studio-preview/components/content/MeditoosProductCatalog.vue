<script setup lang="ts">
import { registeredCatalog } from '../../../frontend/server/utils/registered-catalog.js'
import ProductDiagram from '../../../frontend/components/ProductDiagram.vue'
const props = withDefaults(defineProps<{ group?: string; limit?: number }>(), { group:'', limit:23 })
const products = computed(() => registeredCatalog
  .filter(p=>!props.group||p.group===props.group)
  .slice(0, Math.max(1, Math.min(100, Number(props.limit)||23)))
  .map(p=>({id:p.id,name:p.name,group:p.group})))
</script>
<template>
  <section data-meditoos-component="product-catalog" dir="rtl">
    <h2>کاتالوگ محصولات مدیتوس</h2>
    <div class="catalog-grid">
      <article v-for="product in products" :key="product.id">
        <ProductDiagram :product="product" compact />
        <small>{{product.group}}</small>
        <a :href="'https://meditoos.ir/products/'+product.id">{{product.name}}</a>
      </article>
    </div>
  </section>
</template>
<style scoped>
.catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:10px}
.catalog-grid article{min-width:0;border:1px solid #d6e5e7;border-radius:12px;padding:10px;display:grid;gap:4px}
.catalog-grid a{font-weight:600;color:#075d55}.catalog-grid small{color:#526b76}
</style>
