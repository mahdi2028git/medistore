<script setup>
import {computed,ref,watch,useId} from 'vue'
import {packageTitle,supplementaryProductPhotos} from '../utils/storefront-product-media.mjs'
import {previewPhotoCandidates,samplePreviewCandidates,inlinePreviewFor} from '../utils/storefront-inline-thumbnails.mjs'
import {productParts} from '../utils/product-diagrams.js'
const props=defineProps({product:{type:Object,required:true},compact:Boolean,preferPhoto:Boolean,photoOnly:Boolean})
const emit=defineEmits(['photo-unavailable'])
const failed=ref([])
const photoUrls=computed(()=>(props.preferPhoto||props.photoOnly)?previewPhotoCandidates(props.product,props.compact):[])
const photo=computed(()=>photoUrls.value.find(url=>!failed.value.includes(url))||null)
const markPhotoFailed=()=>{if(photo.value)failed.value=[...failed.value,photo.value];if(props.photoOnly&&!photo.value)emit('photo-unavailable',props.product.id)}
const sampleFailed=ref([])
const sampleUrls=computed(()=>samplePreviewCandidates(props.compact))
const samplePhoto=computed(()=>sampleUrls.value.find(url=>!sampleFailed.value.includes(url))||null)
const markSampleFailed=()=>{if(samplePhoto.value)sampleFailed.value=[...sampleFailed.value,samplePhoto.value]}
const retryPhoto=()=>{failed.value=[];sampleFailed.value=[]}
const sample=computed(()=>props.preferPhoto&&!photo.value&&samplePhoto.value?packageTitle(props.product):'')
const extraPhotos=computed(()=>props.compact?[]:supplementaryProductPhotos(props.product))
const isStaticPhoto=path=>photo.value===path||photo.value===inlinePreviewFor(path)
const parts=computed(()=>productParts(props.product))
const active=ref(null),zoom=ref(1)
const uid='pv-'+useId().replace(/[^a-zA-Z0-9_-]/g,'-')
const paint=k=>'url(#'+uid+'-'+k+')'
const reset=()=>{active.value=null;zoom.value=1}
const changeZoom=delta=>{zoom.value=Math.max(1,Math.min(1.8,Math.round((zoom.value+delta)*10)/10))}
watch(()=>props.product?.id,()=>{reset();retryPhoto()})
const selected=computed(()=>parts.value.find(p=>p.key===active.value))
const count=computed(()=>parts.value.length)
const displayed=computed(()=>selected.value?[selected.value]:parts.value)
function fill(p){return paint('fabric'+(Number(p.key)%3))}
function fabricRect(p){const ratio=p.width&&p.height?p.width/p.height:1;const w=ratio>=1?126:126*ratio,h=ratio>=1?126/ratio:126;return {x:80-w/2,y:80-h/2,w,h}}
function choose(key){if(!props.compact){active.value=active.value===key?null:key;zoom.value=1}}
</script>
<template>
<div class="pv" :class="{'pv-mini':compact}" dir="rtl">
  <span v-if="photo" class="pv-original">
  <img :class="{'pv-set':isStaticPhoto('/media/products/2078834-set.webp'),'pv-drape':isStaticPhoto('/media/products/2078097-drape.webp')}" :key="photo" :src="photo" class="catalog-product-photo" :alt="product.name" width="600" height="600" :loading="compact?'lazy':'eager'" decoding="async" @error="markPhotoFailed">
  <div v-if="extraPhotos.length" class="pv-photo-extras" dir="rtl"><a v-for="extra in extraPhotos" :key="extra.url" :href="extra.url" target="_blank" rel="noopener"><img :src="extra.url" :alt="extra.caption" loading="lazy" decoding="async" width="300" height="225"><small>{{extra.caption}}</small></a></div>
  </span>
  <span v-else-if="!photoOnly&&sample" class="pv-pack" role="img" :aria-label="'نمونه بسته‌بندی '+sample">
    <span class="pv-print"><img class="pv-pack-base"  :src="samplePhoto" :key="samplePhoto" alt="" width="1536" height="1152" :loading="compact?'lazy':'eager'" @error="markSampleFailed">
    <span class="pv-title" dir="rtl" :class="{'pv-long':sample.length>30}">{{ sample }}</span>
    </span>
    <span class="pv-tag" dir="rtl">نمونه بسته‌بندی</span>
  </span>
  <template v-else-if="!photoOnly&&parts.length">
    <div v-if="!compact" class="pv-heading"><div><small>تصویر شماتیک اجزای محصول</small><h3>{{product.name}}</h3></div><span>{{count.toLocaleString('fa-IR')}} جزء</span></div>
    <div class="pv-stage"><div v-if="!compact" class="pv-stagebar"><span>● {{selected?'نمای نزدیک جزء':'نمای تفکیکی محصول'}}</span><span>{{count.toLocaleString('fa-IR')}} جزء</span></div><div class="pv-art" :class="{'pv-zoomed':zoom>1}">
      <svg :viewBox="'0 0 '+(displayed.length*166)+' 176'" :aria-label="'طرح شماتیک '+product.name" :role="compact?'img':'group'" xmlns="http://www.w3.org/2000/svg" :style="!compact?{width:(zoom*100)+'%'}:undefined">
<defs><linearGradient v-for="(tone,j) in [['#d0e9ed','#70b0bd','#327b90'],['#dcf0eb','#83bfb8','#387e84'],['#c4dfea','#619fb8','#2b617b']]" :id="uid+'-fabric'+j" :key="j" x1="0%" y1="0%" x2="95%" y2="100%"><stop offset="0%" :stop-color="tone[0]"/><stop offset="48%" :stop-color="tone[1]"/><stop offset="100%" :stop-color="tone[2]"/></linearGradient><linearGradient :id="uid+'-fold'"><stop offset="0%" stop-color="#214e62" stop-opacity=".2"/><stop offset="48%" stop-color="#f6ffff" stop-opacity=".45"/><stop offset="100%" stop-color="#214e62" stop-opacity=".05"/></linearGradient><radialGradient :id="uid+'-shadow'"><stop offset="0%" stop-color="#173d4d" stop-opacity=".22"/><stop offset="100%" stop-color="#173d4d" stop-opacity="0"/></radialGradient></defs>
        <g v-for="(p,i) in displayed" :key="p.key" :transform="'translate('+(i*166+3)+' 0)'" :class="{'pv-part':!compact}" :role="compact?undefined:'button'" :tabindex="compact?undefined:0" :aria-label="compact?undefined:p.label" :aria-pressed="compact?undefined:active===p.key" @click="choose(p.key)" @keydown.enter.prevent="choose(p.key)" @keydown.space.prevent="choose(p.key)">
          <title>{{p.label}}</title>
          <rect v-if="!compact" x="3" y="5" width="154" height="164" rx="14" fill="#ffffff" fill-opacity=".72" stroke="#d6e5e9"/><ellipse cx="80" cy="148" rx="64" ry="12" :fill="paint('shadow')"/>
          <g :fill="fill(p)" stroke="#276678" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <template v-if="['gown','gown-cuff','surgical'].includes(p.kind)">
              <path v-if="p.kind==='surgical'" d="M56 31 Q66 27 68 23 L92 23 Q95 28 104 31 L121 43 L150 108 L136 117 L111 73 L119 147 Q80 153 41 147 L49 73 L24 117 L10 108 L39 43 Z"/><path v-else d="M56 31 Q66 27 68 23 L92 23 Q95 28 104 31 L143 57 L131 83 L113 72 L119 147 Q80 153 41 147 L47 72 L29 83 L17 57 Z"/><path d="M52 48 Q67 65 58 112 L52 145 L69 148 Q74 115 73 79 Z M100 49 Q90 79 102 111 L109 145 L94 148 Q88 111 88 77 Z" :fill="paint('fold')" stroke="none"/><path d="M54 91 Q68 97 76 90 M91 124 Q102 119 110 126 M55 136 Q66 131 76 136" fill="none" stroke="#e0f4f6" stroke-opacity=".48"/>
              <path d="M68 23 Q80 45 92 23 M47 72 L49 47 M113 72 L111 47 M45 141 Q80 147 115 141" fill="none" stroke="#e0f4f6" stroke-width="2"/>
              <path d="M75 43 L75 139" fill="none" stroke="#39788a" stroke-dasharray="4 4"/>
              <template v-if="p.kind==='gown-cuff'"><path d="M17 57 L25 51 L38 77 L29 83Z M143 57 L135 51 L122 77 L131 83Z" fill="#deedf0"/></template>
            </template>
            <template v-else-if="p.kind.startsWith('pants')">
              <path d="M43 23 H117 L122 71 L113 150 H87 L80 80 L73 150 H47 L38 71 Z"/>
              <path d="M51 40 L61 42 L61 145 L52 145 Z M96 42 L108 40 L109 145 L98 145 Z" :fill="paint('fold')" stroke="none"/><path d="M43 32 H117 M80 40 L80 80 M44 54 L51 71 M116 54 L109 71 M49 80 Q61 86 69 80 M92 98 Q101 105 115 100" fill="none" stroke="#d6eef2" stroke-opacity=".76"/>
              <path v-if="p.kind==='pants-cuff'" d="M46 141 H74 L73 150 H47Z M86 141 H114 L113 150 H87Z" fill="#deedf0"/>
            </template>
            <template v-else-if="p.kind==='cap'">
              <path d="M22 94 C10 65 34 31 65 31 Q80 23 95 31 C126 31 150 65 138 94 Q128 120 80 125 Q32 120 22 94Z"/>
              <path d="M43 45 Q23 78 46 99 L57 103 Q38 74 61 39 Z M99 39 Q126 72 109 100 L117 97 Q137 74 118 46 Z" :fill="paint('fold')" stroke="none"/><ellipse cx="80" cy="104" rx="49" ry="15" fill="#d0e8eb"/>
              <ellipse cx="80" cy="105" rx="37" ry="8" fill="#eef6f7"/>
              <path d="M29 79 Q36 45 66 40 M131 79 Q124 45 94 40 M48 103 l5 5 M60 100 l4 7 M100 100 l-4 7 M112 103 l-5 5" fill="none" stroke="#e0f4f6"/>
            </template>
            <template v-else-if="p.kind==='sleeve'">
              <path d="M57 25 Q80 19 103 25 L112 141 Q80 149 48 141 Z"/>
              <ellipse cx="80" cy="25" rx="23" ry="7" fill="#d0e8eb"/>
              <path d="M49 134 Q80 142 111 134 M59 32 Q80 39 101 32" fill="none" stroke="#e0f4f6" stroke-width="3"/>
            </template>
            <template v-else>
              <rect v-if="p.kind==='drape-double'" :x="fabricRect(p).x+4" :y="fabricRect(p).y+5" :width="fabricRect(p).w" :height="fabricRect(p).h" rx="3" fill="#a9d2d9"/>
              <rect :x="fabricRect(p).x" :y="fabricRect(p).y" :width="fabricRect(p).w" :height="fabricRect(p).h" :rx="p.kind==='sheet-fitted'?11:3"/>
              <rect :x="fabricRect(p).x+5" :y="fabricRect(p).y+5" :width="fabricRect(p).w-10" :height="fabricRect(p).h-10" :rx="p.kind==='sheet-fitted'?8:2" fill="none" stroke="#e0f4f6" :stroke-dasharray="p.kind==='sheet-fitted'?'4 3':undefined"/>
              <circle v-if="p.kind==='drape-hole'" cx="80" cy="80" r="13" fill="#f3f8f9"/>
              <path v-if="p.kind==='pillow'" :d="'M'+(fabricRect(p).x+13)+' '+fabricRect(p).y+' v'+fabricRect(p).h" fill="none" stroke="#e0f4f6" stroke-width="3"/>
            </template>
          </g>
          <text v-if="!compact" x="80" y="163" text-anchor="middle" fill="#264b5b" font-size="10.5" font-weight="600" direction="rtl">{{p.label}}</text>
        </g>
      </svg>
    </div><div v-if="!compact" class="pv-stagefoot"><small>برای دیدن هر جزء، روی آن بزنید.</small><div class="pv-zoom" role="group" aria-label="بزرگ‌نمایی"><button type="button" aria-label="کوچک‌نمایی" :disabled="zoom<=1" @click="changeZoom(-.2)">−</button><span>{{Math.round(zoom*100).toLocaleString('fa-IR')}}٪</span><button type="button" aria-label="بزرگ‌نمایی" :disabled="zoom>=1.8" @click="changeZoom(.2)">+</button></div></div></div>
    <template v-if="!compact">
      <div class="pv-controls" role="group" aria-label="انتخاب جزء محصول"><button type="button" :class="{active:active===null}" :aria-pressed="active===null" @click="reset">نمای کامل</button><button v-for="p in parts" :key="p.key" type="button" :class="{active:active===p.key}" :aria-pressed="active===p.key" @click="choose(p.key)">{{p.label}}</button></div>
      <div class="pv-info" aria-live="polite"><strong>{{selected?selected.label:count>1?'اجزای ست':parts[0].label}}</strong><span v-if="selected?.dimensions">{{selected.dimensions}}</span><span v-else-if="!selected&&count===1&&parts[0].dimensions">{{parts[0].dimensions}}</span><span v-else>{{selected?'این جزء به‌صورت شماتیک نمایش داده شده است.':parts.map(p=>p.label).join('، ')}}</span></div>
    </template>
    <small v-if="compact && preferPhoto" class="diagram-caption">تصویر شماتیک</small>
    <small v-if="!compact" class="pv-note">طرح شماتیک برای شناخت محصول است؛ عکس واقعی، رنگ قطعی یا الگوی برش نیست. ابعاد و جزئیات فقط بر اساس مشخصات ثبت‌شده نمایش داده می‌شوند.</small>
  </template>
  <div v-else-if="!photoOnly" class="pv-empty">نمای تصویری این محصول هنوز ثبت نشده است.</div>
  <button v-if="!photoOnly && !compact && (failed.length||sampleFailed.length) && !photo" type="button" class="pv-retry" @click="retryPhoto">بارگذاری دوباره عکس</button>
  <small v-if="!photoOnly && sample && !compact" class="pv-caption">نام کالا روی عکس نمونه درج شده است. تعداد، سری ساخت و تاریخ روی عکس مربوط به بستهٔ نمونه است.</small>
</div>
</template>
<style scoped>
.pv img.catalog-product-photo{width:100%;height:auto;max-height:620px;object-fit:contain;display:block;background:white;border-radius:16px;opacity:1}
.pv.pv-mini img.catalog-product-photo{height:110px}
.pv.pv-mini .diagram-caption{display:block;color:#245455;font-size:12px;line-height:1.6}
.pv{color:#254652;line-height:1.75;min-width:0}.pv-heading{display:flex;align-items:start;justify-content:space-between;gap:12px}.pv-heading h3{margin:3px 0 10px;font-size:clamp(17px,2vw,24px)}.pv-heading small,.pv-note{color:#55717a}.pv-heading>span{padding:4px 10px;border:1px solid #d5e5e7;border-radius:20px;white-space:nowrap;font-size:12px}.pv-art{background:#f1f7f8;border-radius:14px;padding:12px;min-width:0}.pv-art svg{display:block;width:100%;height:auto;max-height:300px;overflow:visible;margin:auto}.pv-part{cursor:pointer;outline:none}.pv-part:focus-visible>rect,.pv-part:hover>rect{stroke:#087e83;stroke-width:2.5}.pv-controls{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}.pv-controls button{font:inherit;background:white;color:#254652;border:1px solid #bfd4d8;border-radius:8px;padding:8px 12px;min-height:42px;cursor:pointer}.pv-controls button.active{background:#175c64;color:white;border-color:#175c64}.pv-controls button:focus-visible{outline:2px solid #087e83;outline-offset:2px}.pv-info{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 14px;padding:10px 12px;background:#eef5f5;border-radius:8px;margin-bottom:8px}.pv-info span{font-size:13px}.pv-note{display:block;font-size:11px}.pv-mini{width:100%;pointer-events:none}.pv-mini .pv-art{padding:4px;background:transparent}.pv-mini .pv-art svg{height:110px;width:100%}.pv-empty{padding:18px;text-align:center;color:#55717a;font-size:13px}
@media(max-width:600px){.pv-art{padding:5px}.pv-controls button{font-size:12px;padding:7px 10px}}
 .pv:not(.pv-mini){padding:clamp(10px,2vw,20px);background:#fff;border:1px solid #e0eaed;border-radius:20px}.pv-heading{align-items:center;margin-bottom:12px}.pv-heading h3{color:#143d4c;font-weight:800}.pv-stage{overflow:hidden;border:1px solid #d5e5e9;border-radius:18px;background:radial-gradient(ellipse at 50% 35%,#fff 0%,#edf5f6 65%,#e0ebee 100%)}.pv-stagebar,.pv-stagefoot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 14px;font-size:12px;color:#42636e}.pv-art{background:transparent;padding:10px 14px;overflow:auto;direction:ltr;overscroll-behavior-x:contain}.pv-art svg{max-height:360px;transition:width .22s ease-out;max-width:none;min-width:0}.pv-zoomed svg{max-height:none}.pv-part>g{transform-box:fill-box;transform-origin:center;transition:transform .24s ease}.pv-part:hover>g,.pv-part:focus-visible>g{transform:translateY(-3px)}.pv-zoom{display:flex;align-items:center;gap:9px;direction:ltr}.pv-zoom button{font:600 19px Tahoma,Arial;background:#fff;color:#245465;border:1px solid #c9dade;border-radius:8px;width:36px;height:36px;cursor:pointer}.pv-zoom button:disabled{opacity:.42;cursor:default}.pv-zoom span{min-width:43px;text-align:center}.pv-info{padding:14px;border-inline-start:3px solid #087e83}.pv-mini .pv-stage{border:0;background:transparent}.pv-mini .pv-art{overflow:hidden}.pv-mini .pv-art svg{height:110px}.pv-note{line-height:1.9}@media(min-width:800px){.pv:not(.pv-mini) .pv-art svg{max-width:660px}.pv:not(.pv-mini) .pv-zoomed svg{max-width:none}}@media(max-width:600px){.pv-stagebar,.pv-stagefoot{padding:8px}.pv-art{padding:4px}}@media(prefers-reduced-motion:reduce){.pv-art svg,.pv-part>g{transition:none}}

.pv-pack{position:relative;width:100%;max-width:780px;margin:auto;overflow:hidden;border-radius:12px;container-type:inline-size;display:block;direction:ltr}
.pv-pack img.pv-pack-base{display:block;width:100%;height:auto;max-height:none;aspect-ratio:4/3}
.pv-pack .pv-title{position:absolute;left:41.95%;top:52.9%;width:29.65%;height:11.65%;transform:rotate(4.5deg);background:#c4c0b9 url('/media/products/paper.webp') center/100% 100%;display:flex;align-items:center;justify-content:center;text-align:center;color:#191612;font:700 2.38cqw/1.35 Tahoma,Arial,sans-serif;box-shadow:0 0 .25cqw .16cqw #c2bfb9;overflow:hidden;white-space:normal;letter-spacing:normal}
.pv-pack .pv-long{font-size:1.68cqw}
.pv-pack .pv-tag{position:absolute;bottom:4%;right:3%;background:#fff;color:#24424a;font:normal clamp(10px,2.6cqw,14px)/1.7 Tahoma,sans-serif;border-radius:5px;padding:0 5px}
.pv-mini .pv-pack{max-width:147px}
.pv-caption{display:block;color:#48616a;font-size:12px;line-height:1.8;margin-top:8px}

.pv-print{display:block;position:relative;transform:rotate(-4.5deg) scale(1.13);direction:ltr}
.pv .pv-print img.pv-pack-base{border-radius:0}
.pv .pv-original{display:block;overflow:hidden;border-radius:14px;direction:ltr}
.pv-original img.pv-set{transform:rotate(-3deg) scale(1.08)}
.pv-original img.pv-drape{transform:rotate(3.8deg) scale(1.1)}
.pv-photo-extras{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}.pv-photo-extras a{display:grid;gap:4px;padding:8px;border:1px solid #d6e5e9;border-radius:10px;color:#245465;text-decoration:none}.pv-photo-extras img{width:100%;height:auto;max-height:160px;object-fit:contain}.pv-photo-extras small{line-height:1.75}
</style>
