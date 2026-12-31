<script setup>
import {computed, ref, watch} from 'vue'
import {isOriginalMeditoos} from '../shared/saba-additional-public-catalog.mjs'
const props=defineProps({product:{type:Object,required:true},compact:Boolean,photoOnly:Boolean})
const emit=defineEmits(['photo-unavailable'])
const original=computed(()=>isOriginalMeditoos(props.product.id))
const failed=ref([])
const infoPhoto=computed(()=>props.product.informationalOnly
  ? props.product.photos?.find(p=>typeof p?.url==='string'&&/^\/media\/products\/[a-z0-9][a-z0-9-]*\.(?:webp|jpg|jpeg|png)$/.test(p.url)&&!failed.value.includes(p.url))
  : null)
watch(()=>props.product.slug??props.product.id,()=>{failed.value=[]})
function photoFailed(){if(infoPhoto.value)failed.value=[...failed.value,infoPhoto.value.url];if(props.photoOnly&&!infoPhoto.value)emit('photo-unavailable',props.product.slug??props.product.id)}
</script>
<template>
 <div class="model-visual" :class="{'model-visual-compact':compact}" dir="rtl">
  <figure v-if="infoPhoto" class="model-photo">
   <img :src="infoPhoto.url" :alt="infoPhoto.caption" width="600" height="450" loading="lazy" decoding="async" @error="photoFailed">
   <figcaption>{{infoPhoto.edited?'تصویر ویرایش‌شده':'عکس واقعی یک گونه'}}: {{infoPhoto.caption}}</figcaption>
  </figure>
  <div v-else-if="!photoOnly" class="sample-label" :aria-label="'تصویر نمونه برچسب '+product.name">
   <div class="sample-brand"><img v-if="original" src="/meditoos-icon.png" width="32" height="32" alt="" loading="lazy" decoding="async"><span>{{original?'مدیتوس':'توسعه تجهیز صبا'}}</span></div>
   <span class="sample-divider" aria-hidden="true"></span>
   <small>{{product.group}}</small>
   <strong>{{product.name}}</strong>
   <span class="sample-badge">تصویر نمونه</span>
   <small class="sample-disclaimer">عکس واقعی موجود نیست</small>
  </div>
 </div>
</template>
<style scoped>
.model-visual{display:block;width:100%;min-width:0;max-width:640px;margin:auto;color:#174454;box-sizing:border-box}
.sample-label{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:8px;min-height:180px;padding:clamp(14px,4vw,25px);background:#fff;border:1px solid #c8dfe0;border-top:6px solid #1e7a7f;border-radius:12px;box-shadow:0 3px 14px #143f5110;box-sizing:border-box;overflow-wrap:anywhere;white-space:normal;text-align:right}
.sample-brand{display:flex;align-items:center;gap:6px;font-weight:700;color:#13595e;font-size:clamp(12px,2vw,17px)}
.sample-brand img{display:block;width:24px;height:24px;object-fit:contain}
.sample-divider{width:100%;height:1px;background:#d3e6e5}
.sample-label strong{font-size:clamp(14px,2.4vw,21px);line-height:1.55}
.sample-label small{font-size:12px;line-height:1.5;color:#42626d}
.sample-label .sample-disclaimer{color:#5d7379;font-size:11px}
.sample-badge{align-self:flex-start;border-radius:6px;background:#e8f4f3;color:#175e64;font-size:12px;font-weight:700;padding:3px 7px}
.model-visual-compact .sample-label{min-height:145px;padding:9px;gap:5px;border-top-width:4px}
.model-visual-compact .sample-label strong{font-size:13px}
.model-visual-compact .sample-brand{font-size:11px}
.model-visual-compact .sample-brand img{width:20px;height:20px}
.model-visual-compact .sample-disclaimer{font-size:10px}
.model-photo{margin:0;display:grid;gap:4px}.model-photo img{width:100%;height:auto;max-height:300px;object-fit:contain;border-radius:10px}.model-photo figcaption{font-size:11px;color:#42626d;text-align:center;line-height:1.6}.model-visual-compact .model-photo img{height:130px}
</style>
