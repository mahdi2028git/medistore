<script setup>
import {computed,ref} from 'vue'
import CatalogLabelVisual from './CatalogLabelVisual.vue'
import {publicAdditionalProductionProducts as additionalProductionProducts,publicAdditionalProductGroups as additionalProductGroups,publicAdditionalProductBySlug as additionalProductBySlug} from '../shared/saba-finished-public-catalog.mjs'
import {storefrontSearchResults} from '../utils/storefront-header-search.mjs'
const props=defineProps({query:{type:String,default:''},compact:{type:Boolean,default:false},detailSlug:{type:String,default:''},photoOnly:Boolean})
const localQuery=ref(''),group=ref(''),failedPhotos=ref([])
const hasPhoto=p=>Array.isArray(p.photos)&&p.photos.some(photo=>typeof photo?.url==='string'&&/^\/media\/products\/[a-z0-9][a-z0-9-]*\.(?:webp|jpg|jpeg|png)$/.test(photo.url))&&!failedPhotos.value.includes(p.slug)
function photoUnavailable(slug){if(!failedPhotos.value.includes(slug))failedPhotos.value=[...failedPhotos.value,slug]}
const routeFor=p=>'/production-catalog?model='+encodeURIComponent(p.slug)
const selected=computed(()=>additionalProductBySlug(props.detailSlug))
const results=computed(()=>{const q=props.compact?props.query:localQuery.value;const list=q.trim()?storefrontSearchResults([],q,{group:group.value||'همه محصولات'}).map(r=>r.product):additionalProductionProducts.filter(p=>!group.value||p.group===group.value);return props.compact&&props.photoOnly?list.filter(hasPhoto):list})
const visible=computed(()=>props.compact&&!props.query.trim()?[...results.value].sort((a,b)=>Number(b.slug.endsWith('-mri'))-Number(a.slug.endsWith('-mri'))):results.value)
const count=n=>new Intl.NumberFormat('fa-IR').format(n)
function printSheet(){if(import.meta.client)window.print()}
</script>
<template>
 <section class="other-catalog" :id="compact?'other-production-catalog':undefined" dir="rtl">
  <template v-if="!compact&&detailSlug">
   <nav class="crumb"><a href="/#catalog">محصولات اصلی</a><span> / </span><a href="/production-catalog">سایر محصولات تولیدی</a><span v-if="selected"> / {{selected.name}}</span></nav>
   <article v-if="selected" class="info-sheet">
    <div class="info-head"><span class="info-label">برگه معرفی اولیه</span><h1>{{selected.name}}</h1><p>{{selected.group}} · توسعه تجهیز صبا</p></div>
    <p>{{selected.summary}}</p>
    <section v-if="selected.photos?.length" class="real-product-gallery" aria-label="تصاویر گونه محصول"><h2>{{selected.photos.some(p=>!p.edited)?'تصاویر گونه محصول':'تصویر ویرایش‌شده گونه محصول'}}</h2><figure v-for="photo in selected.photos" :key="photo.url"><a :href="photo.url" target="_blank" rel="noopener"><img :src="photo.url" :alt="photo.caption" width="1200" height="900" loading="lazy" decoding="async"></a><figcaption>{{photo.caption}}{{photo.edited?'؛ تصویر ویرایش‌شده از عکس اصلی.':'؛ عکس نمونه بسته‌بندی همین گونه است.'}}</figcaption></figure></section>
    <CatalogLabelVisual v-else :product="selected"/>
    <h2>مدل‌ها و مشخصات ثبت‌شده</h2>
    <ul class="variant-list"><li v-for="v in selected.variants" :key="v">{{v}}</li></ul>
    <dl class="facts"><div><dt>عکس و کاتالوگ رسمی</dt><dd>{{selected.photos?.some(p=>!p.edited)?'عکس واقعی موجود؛ کاتالوگ رسمی در حال تکمیل':selected.photos?.length?'تصویر ویرایش‌شده موجود؛ کاتالوگ رسمی در حال تکمیل':'در حال تکمیل'}}</dd></div><div><dt>بسته مادر، قیمت و موجودی</dt><dd>نیازمند تأیید</dd></div><div><dt>وضعیت عرضه و مجوز</dt><dd>برای مشاهده اطلاعات اولیه؛ قابل سفارش آنلاین نیست.</dd></div></dl>
    <p class="notice">این برگه معرفی بر اساس مدل‌های ثبت‌شده تولید است، نه کاتالوگ رسمی تأییدشده، مجوز عرضه یا تأییدیه بالینی. برای مشخصات نهایی با واحد فروش تماس بگیرید.</p>
    <div class="sheet-actions"><button type="button" class="sheet-print" @click="printSheet">چاپ / ذخیره PDF برگه معرفی</button><a href="/production-catalog">همه محصولات تولیدی دیگر</a><a v-if="selected.relatedOriginal" :href="'/products/'+selected.relatedOriginal">مشاهده مدل اولیه</a></div>
   </article>
   <div v-else class="notice"><h1>این مدل در فهرست معرفی موجود نیست</h1><a href="/production-catalog">مشاهده سایر محصولات</a></div>
  </template>
  <template v-else>
   <header class="other-head"><div><small>توسعه تجهیز صبا</small><h2>{{compact?'سایر محصولات تولیدی':'کاتالوگ معرفی سایر محصولات تولیدی'}}</h2><p>مدل‌های دیگر پوشاک، منسوجات و کیف بیمار؛ برگه‌های معرفی اولیه، فقط برای مشاهده اطلاعات.</p></div><a v-if="compact" href="/production-catalog" class="all-link">همه مدل‌ها ({{count(additionalProductionProducts.length)}}) ←</a><a v-else href="/#catalog" class="all-link">بازگشت به محصولات اصلی ←</a></header>
   <div v-if="!compact" class="other-controls"><label>جستجو در برگه‌های معرفی<input v-model="localQuery" type="search" placeholder="مثلاً لباس زنانه XL"/></label><label>دسته‌بندی<select v-model="group"><option value="">همه دسته‌ها</option><option v-for="g in additionalProductGroups" :key="g">{{g}}</option></select></label></div>
   <p class="found">{{count(results.length)}} مدل{{compact&&query?' مطابق جستجو':''}}</p>
   <p v-if="!results.length" class="notice">مدلی مطابق این جستجو در برگه‌های معرفی دیگر پیدا نشد.</p>
   <div class="other-grid"><article v-for="p in visible" :key="p.slug" class="other-card">
    <CatalogLabelVisual :product="p" compact :photo-only="photoOnly&&compact" @photo-unavailable="photoUnavailable"/>
    <div class="card-content"><small>{{p.group}}</small><h3><a :href="routeFor(p)">{{p.name}}</a></h3><p>{{p.variants.length===1?p.variants[0]:count(p.variants.length)+' گونه دارای مشخصات ثبت‌شده'}}</p><span class="info-label">{{p.photos?.some(x=>!x.edited)?'فقط اطلاعات · عکس واقعی یک گونه':p.photos?.length?'فقط اطلاعات · تصویر ویرایش‌شده':'فقط اطلاعات · عکس در حال تکمیل'}}</span><a class="detail-link" :href="routeFor(p)">مشخصات و برگه معرفی ←</a></div>
   </article></div>
   <p class="notice">محصولات این بخش هنوز برای ثبت سفارش آنلاین فعال نشده‌اند. برای مدل، بسته‌بندی، قیمت و وضعیت عرضه اطلاعات نهایی جداگانه تأیید می‌شود.</p>
  </template>
 </section>
</template>
<style scoped>
.other-catalog{margin:24px 0;padding:clamp(12px,3vw,24px);background:#fff;border:1px solid #dce8e8;border-radius:20px;color:#23483d}.other-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.other-head h2{margin:5px 0;font-size:clamp(20px,3vw,28px)}.other-head small,.found{color:#527078}.other-head p{margin:6px 0;font-size:14px}.all-link,.detail-link,.sheet-actions a{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;min-height:44px;background:#edf7f4;color:#075d55;font-weight:700;border-radius:9px;padding:8px 12px}.other-controls{display:grid;grid-template-columns:1fr minmax(150px,1fr);gap:10px;margin:12px 0}.other-controls label{display:grid;gap:5px}.other-controls input,.other-controls select{width:100%;min-height:44px;box-sizing:border-box;font:inherit;border:1px solid #b9d1c9;border-radius:8px;padding:8px;background:white;color:#23483d}.other-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}.other-card{border:1px solid #dce8e8;border-radius:14px;overflow:hidden;min-width:0;display:grid;grid-template-rows:auto 1fr}.sheet-art{height:92px;display:grid;place-content:center;justify-items:center;gap:4px;background:linear-gradient(125deg,#f3f9f8,#e3f0ed);color:#53766e;font-size:11px}.card-content{display:flex;flex-direction:column;gap:6px;padding:12px}.card-content h3{margin:0;font-size:15px;line-height:1.75}.card-content h3 a{color:#173849;text-decoration:none}.card-content small{color:#526b76;font-size:11px}.card-content p{margin:0;font-size:12px;line-height:1.75}.info-label{align-self:flex-start;border-radius:6px;background:#f2f5f4;color:#527060;padding:5px 8px;font-size:11px}.detail-link{margin-top:auto;font-size:12px;text-align:center;padding:6px 5px}.notice{padding:10px;background:#f3f6f5;color:#456a5e;border-radius:8px;font-size:13px;line-height:1.9;margin:12px 0}.more-btn,.sheet-print{min-height:44px;padding:8px 12px;border:0;border-radius:9px;font:inherit;background:#087d79;color:white;cursor:pointer;margin-top:12px}.crumb{display:flex;flex-wrap:wrap;gap:7px;font-size:13px}.crumb a{color:#075d55}.info-sheet{max-width:760px;margin:auto;padding:16px 0}.info-head{border-bottom:1px solid #d5e8e1;padding-bottom:15px}.info-head h1{font-size:clamp(23px,4vw,36px);margin:10px 0}.variant-list{list-style:none;padding:0;display:grid;gap:8px}.variant-list li{border:1px solid #d5e8e1;padding:12px;border-radius:8px}.facts{display:grid;gap:8px}.facts div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:12px;background:#f7faf9;border-radius:8px}.facts dt{font-weight:bold}.facts dd{margin:0}.sheet-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sheet-actions .sheet-print{margin:0}@media(max-width:540px){.other-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.other-controls{grid-template-columns:1fr}.card-content{padding:8px}.card-content h3{font-size:13px}.card-content p,.detail-link{font-size:11px}.sheet-art{height:76px}}@media print{.sheet-actions,.crumb{display:none!important}.other-catalog{border:0;margin:0;padding:0}.info-sheet{max-width:none}}
.real-product-gallery{margin:16px 0;padding:12px;background:#f7faf9;border-radius:12px}.real-product-gallery h2{font-size:18px;margin:0 0 8px}.real-product-gallery figure{margin:0}.real-product-gallery img{width:100%;height:auto;max-height:460px;object-fit:contain;display:block;border-radius:9px}.real-product-gallery figcaption{font-size:13px;line-height:1.75;color:#456a5e;padding-top:8px}
</style>
