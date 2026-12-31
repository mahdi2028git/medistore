<script setup>
const route=useRoute()
const {data:products,error}=await useFetch('/api/catalog',{default:()=>[]})
const product=computed(()=>(products.value||[]).find(p=>String(p.id)===String(route.params.id)))
if(!error.value&&!product.value)throw createError({statusCode:404,statusMessage:'Product not found'})
const failed=ref(false)
watch(()=>product.value?.photo,()=>{failed.value=false})
useSeoMeta({title:()=>product.value?product.value.title+' | Meditoos':'Product information | Meditoos',description:()=>product.value?'View specifications and quotation information for '+product.value.title: 'Meditoos product catalogue'})
useHead(()=>product.value?{link:[{rel:'canonical',href:'https://en.meditoos.ir/products/'+product.value.id},{rel:'alternate',hreflang:'fa',href:product.value.originalUrl}]}:{})
</script>
<template>
 <div class="shell section">
  <NuxtLink class="text-link" to="/#catalog">← Back to catalogue</NuxtLink>
  <div v-if="error" class="notice" role="alert">Product information is temporarily unavailable. Please try again later.</div>
  <div v-else-if="product" class="detail">
   <div class="detail-media"><img v-if="product.photo&&!failed" :src="product.photo" :alt="product.title" width="600" height="500" @error="failed=true"><div v-else class="no-photo"><span aria-hidden="true">+</span><small>Product photograph not available</small></div></div>
   <div><p class="kicker">{{product.category}}</p><h1 class="detail-title">{{product.title}}</h1><p class="source-name" lang="fa" dir="rtl">{{product.sourceName}}</p><p v-if="!product.translated">An English title is not yet available for this product.</p>
   <h2 class="spec-title">Product specifications</h2>
   <dl v-if="product.specs.length" class="specs"><div v-for="s in product.specs" :key="s.label"><dt>{{s.label}}</dt><dd>{{s.value}}</dd></div></dl><p v-else>Contact sales for detailed specifications.</p>
   <div class="quote"><strong>Request a quotation</strong><p>Final price, availability and delivery are confirmed by the sales team.</p><a v-if="product.orderable" class="button" :href="product.originalUrl">Order or enquire (Persian) ↗</a><a class="button outline" href="tel:+982191015246">Call sales</a></div>
   <a class="text-link" :href="product.originalUrl">View the original product listing ↗</a>
   </div>
  </div>
 </div>
</template>