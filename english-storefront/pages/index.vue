<script setup>
const {data:products,status,error,refresh}=await useFetch('/api/catalog',{default:()=>[]})
const query=ref(''),category=ref('All products')
const categories=computed(()=>['All products',...new Set((products.value||[]).map(p=>p.category))])
const visible=computed(()=>{
 const q=query.value.trim().toLowerCase()
 return (products.value||[]).filter(p=>(category.value==='All products'||p.category===category.value)&&(!q||[p.title,p.sourceName,p.category,...p.specs.map(s=>s.value)].join(' ').toLowerCase().includes(q)))
})
const hero=computed(()=>(products.value||[]).find(p=>p.id===2078834&&p.photo)||(products.value||[]).find(p=>p.photo))
const heroFailed=ref(false)
watch(()=>hero.value?.photo,()=>{heroFailed.value=false})
const title='Meditoos | Medical apparel and hospital textiles'
const description='Explore Meditoos medical apparel, patient clothing sets, surgical drapes, hospital sheets and protective accessories. Request institutional purchase quotations.'
useSeoMeta({title,description,ogTitle:title,ogDescription:description,ogType:'website'})
useHead({link:[{rel:'canonical',href:'https://en.meditoos.ir/'},{rel:'alternate',hreflang:'fa',href:'https://meditoos.ir/'},{rel:'alternate',hreflang:'en',href:'https://en.meditoos.ir/'}]})
</script>
<template>
 <div>
  <section class="hero"><div class="shell hero-grid">
    <div class="hero-copy"><div class="eyebrow"><span class="dot"></span> MEDICAL APPAREL · HOSPITAL TEXTILES</div><h1>Made for<br><em>professional care.</em></h1><p>Explore medical clothing, surgical drapes and hospital textiles from Meditoos, the storefront of Tose'e Tajhiz Saba.</p>
      <div class="hero-cta"><a class="button" href="#catalog">Explore products <span aria-hidden="true">→</span></a><a class="button outline" href="#contact">Request a quotation</a></div>
      <div class="hero-notes"><span>✓ Product specifications</span><span>✓ Institutional enquiries</span></div>
    </div>
    <div class="hero-visual"><div class="hero-label">MEDITOOS <span>•</span> PRODUCT COLLECTION</div><img v-if="hero?.photo&&!heroFailed" :src="hero.photo" :alt="hero.title" width="600" height="450" fetchpriority="high" @error="heroFailed=true"><div v-else class="hero-fallback"><img src="https://meditoos.ir/meditoos-icon-192.png" width="100" height="100" alt=""><span>Medical apparel</span></div><p v-if="hero" class="caption">{{hero.title}} <small>View in the catalogue</small></p></div>
  </div></section>
  <section class="shell service-strip" aria-label="Product information"><div><strong>Medical apparel</strong><span>Patient &amp; surgical clothing</span></div><div><strong>Hospital textiles</strong><span>Sheets, drapes and pillowcases</span></div><div><strong>Institutional sales</strong><span>Quotation and order support</span></div></section>
  <section id="catalog" class="shell section">
   <div class="section-header"><div><p class="kicker">PRODUCT CATALOGUE</p><h2>Find the right product.</h2><p>Browse the current approved public catalogue.</p></div><a href="https://meditoos.ir/#catalog" class="text-link">Persian catalogue ↗</a></div>
   <div class="filters"><label class="search"><span aria-hidden="true">⌕</span><input v-model="query" placeholder="Search by name, size or category" aria-label="Search products"><button v-if="query" @click="query=''" aria-label="Clear search">×</button></label><label class="category"><span>Category</span><select v-model="category"><option v-for="c in categories" :key="c">{{c}}</option></select></label></div>
   <div v-if="error" class="notice" role="alert">The catalogue is temporarily unavailable. <button class="button mini" @click="refresh()">Retry</button></div>
   <p v-else-if="status==='pending'" class="notice" aria-live="polite">Loading catalogue…</p>
   <template v-else><div class="results" role="status">{{visible.length}} products</div><div v-if="visible.length" class="product-grid"><ProductCard v-for="p in visible" :key="p.id" :product="p"/></div><div v-else class="notice">No matching products. <button class="button mini" @click="query='';category='All products'">Reset filters</button></div></template>
  </section>
  <section id="about" class="about"><div class="shell about-grid"><div><p class="kicker">ABOUT MEDITOOS</p><h2>Medical apparel for healthcare facilities.</h2></div><div><p>Meditoos presents Tose'e Tajhiz Saba products, including patient gowns and clothing sets, surgical apparel, drapes and hospital textiles. Product specifications are based on the current published catalogue.</p><p>For institutional purchases, final pricing, stock and delivery timing are confirmed after review of your request. No online payment or stock reservation is made on this English information site.</p></div></div></section>
  <section id="contact" class="shell section contact"><div><p class="kicker">CONTACT &amp; QUOTATIONS</p><h2>Let's discuss your requirements.</h2><p>For product information, quotations or purchasing support, contact our sales team.</p></div><div class="contact-card"><h3>Sales and support</h3><a class="phone" href="tel:+982191015246">+98 21 9101 5246</a><address>Ahmadabad Mostowfi, Hasanabad Khaleseh, Shaghayegh Street, Sayeh Alley, No. 7/3, Tehran, Iran.<br>Postal code: 3313193419</address><a class="button" href="https://meditoos.ir/#catalog">Continue to order portal (Persian) ↗</a></div></section>
 </div>
</template>