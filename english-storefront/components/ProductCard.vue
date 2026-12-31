<script setup>
const props=defineProps({product:{type:Object,required:true}})
const failed=ref(false)
watch(()=>props.product.photo,()=>{failed.value=false})
</script>
<template>
 <NuxtLink class="product" :to="'/products/'+product.id">
  <div class="product-media">
    <img v-if="product.photo&&!failed" :src="product.photo" :alt="product.title" loading="lazy" width="320" height="240" @error="failed=true">
    <div v-else class="no-photo"><span aria-hidden="true">+</span><small>Product image not available</small></div>
    <span v-if="product.featured" class="tag">Featured</span>
  </div>
  <div class="product-body"><small>{{product.category}}</small><h3>{{product.title}}</h3><p v-if="!product.translated" lang="fa" dir="rtl">{{product.sourceName}}</p><span class="product-link">View specifications <span aria-hidden="true">→</span></span></div>
 </NuxtLink>
</template>