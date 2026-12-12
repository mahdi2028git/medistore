<script setup>
import {computed,ref,watch} from 'vue'
import {productParts} from '../utils/product-diagrams.js'
const props=defineProps({product:{type:Object,required:true},compact:Boolean})
const parts=computed(()=>productParts(props.product))
const active=ref(null)
watch(()=>props.product?.id,()=>{active.value=null})
const selected=computed(()=>parts.value.find(p=>p.key===active.value))
const count=computed(()=>parts.value.length)
const displayed=computed(()=>selected.value?[selected.value]:parts.value)
const colors=['#62a6b8','#79b6bc','#4e92a5']
function fill(p){return colors[Number(p.key)%colors.length]}
function fabricRect(p){const ratio=p.width&&p.height?p.width/p.height:1;const w=ratio>=1?126:126*ratio,h=ratio>=1?126/ratio:126;return {x:80-w/2,y:80-h/2,w,h}}
function choose(key){if(!props.compact)active.value=active.value===key?null:key}
</script>
<template>
<div class="pv" :class="{'pv-mini':compact}" dir="rtl">
  <template v-if="parts.length">
    <div v-if="!compact" class="pv-heading"><div><small>نمای شماتیک اجزای محصول</small><h3>{{product.name}}</h3></div><span>{{count.toLocaleString('fa-IR')}} جزء</span></div>
    <div class="pv-art">
      <svg :viewBox="'0 0 '+(displayed.length*166)+' 176'" :aria-label="'طرح شماتیک '+product.name" :role="compact?'img':'group'" xmlns="http://www.w3.org/2000/svg">
        <g v-for="(p,i) in displayed" :key="p.key" :transform="'translate('+(i*166+3)+' 0)'" :class="{'pv-part':!compact}" :role="compact?undefined:'button'" :tabindex="compact?undefined:0" :aria-label="compact?undefined:p.label" :aria-pressed="compact?undefined:active===p.key" @click="choose(p.key)" @keydown.enter.prevent="choose(p.key)" @keydown.space.prevent="choose(p.key)">
          <title>{{p.label}}</title>
          <rect v-if="!compact" x="3" y="5" width="154" height="164" rx="14" fill="#ffffff" stroke="#d6e5e9"/>
          <g :fill="fill(p)" stroke="#276678" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <template v-if="['gown','gown-cuff','surgical'].includes(p.kind)">
              <path d="M56 31 Q66 27 68 23 L92 23 Q95 28 104 31 L143 57 L131 83 L113 72 L119 147 Q80 153 41 147 L47 72 L29 83 L17 57 Z"/>
              <path d="M68 23 Q80 45 92 23 M47 72 L49 47 M113 72 L111 47 M45 141 Q80 147 115 141" fill="none" stroke="#e0f4f6" stroke-width="2"/>
              <path d="M75 43 L75 139" fill="none" stroke="#39788a" stroke-dasharray="4 4"/>
              <template v-if="p.kind!=='gown'"><path d="M17 57 L25 51 L38 77 L29 83Z M143 57 L135 51 L122 77 L131 83Z" fill="#deedf0"/></template>
            </template>
            <template v-else-if="p.kind.startsWith('pants')">
              <path d="M43 23 H117 L122 71 L113 150 H87 L80 80 L73 150 H47 L38 71 Z"/>
              <path d="M43 32 H117 M80 40 L80 80 M44 54 L51 71 M116 54 L109 71" fill="none" stroke="#d6eef2"/>
              <path v-if="p.kind==='pants-cuff'" d="M46 141 H74 L73 150 H47Z M86 141 H114 L113 150 H87Z" fill="#deedf0"/>
            </template>
            <template v-else-if="p.kind==='cap'">
              <path d="M22 94 C10 65 34 31 65 31 Q80 23 95 31 C126 31 150 65 138 94 Q128 120 80 125 Q32 120 22 94Z"/>
              <ellipse cx="80" cy="104" rx="49" ry="15" fill="#d0e8eb"/>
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
    </div>
    <template v-if="!compact">
      <div class="pv-controls" role="group" aria-label="انتخاب جزء محصول"><button type="button" :class="{active:active===null}" :aria-pressed="active===null" @click="active=null">نمای کامل</button><button v-for="p in parts" :key="p.key" type="button" :class="{active:active===p.key}" :aria-pressed="active===p.key" @click="choose(p.key)">{{p.label}}</button></div>
      <div class="pv-info" aria-live="polite"><strong>{{selected?selected.label:count>1?'اجزای ست':parts[0].label}}</strong><span v-if="selected?.dimensions">{{selected.dimensions}}</span><span v-else-if="!selected&&count===1&&parts[0].dimensions">{{parts[0].dimensions}}</span><span v-else>{{selected?'این جزء به‌صورت شماتیک نمایش داده شده است.':parts.map(p=>p.label).join('، ')}}</span></div>
    </template>
    <small v-if="!compact" class="pv-note">طرح شماتیک برای شناخت محصول است؛ عکس واقعی، رنگ قطعی یا الگوی برش نیست. ابعاد و جزئیات فقط بر اساس مشخصات ثبت‌شده نمایش داده می‌شوند.</small>
  </template>
  <div v-else class="pv-empty">نمای تصویری این محصول هنوز ثبت نشده است.</div>
</div>
</template>
<style scoped>
.pv{color:#254652;line-height:1.75;min-width:0}.pv-heading{display:flex;align-items:start;justify-content:space-between;gap:12px}.pv-heading h3{margin:3px 0 10px;font-size:clamp(17px,2vw,24px)}.pv-heading small,.pv-note{color:#55717a}.pv-heading>span{padding:4px 10px;border:1px solid #d5e5e7;border-radius:20px;white-space:nowrap;font-size:12px}.pv-art{background:#f1f7f8;border-radius:14px;padding:12px;min-width:0}.pv-art svg{display:block;width:100%;height:auto;max-height:300px;overflow:visible;margin:auto}.pv-part{cursor:pointer;outline:none}.pv-part:focus-visible>rect,.pv-part:hover>rect{stroke:#087e83;stroke-width:2.5}.pv-controls{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}.pv-controls button{font:inherit;background:white;color:#254652;border:1px solid #bfd4d8;border-radius:8px;padding:8px 12px;min-height:42px;cursor:pointer}.pv-controls button.active{background:#175c64;color:white;border-color:#175c64}.pv-controls button:focus-visible{outline:2px solid #087e83;outline-offset:2px}.pv-info{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 14px;padding:10px 12px;background:#eef5f5;border-radius:8px;margin-bottom:8px}.pv-info span{font-size:13px}.pv-note{display:block;font-size:11px}.pv-mini{width:100%;pointer-events:none}.pv-mini .pv-art{padding:4px;background:transparent}.pv-mini .pv-art svg{height:110px;width:100%}.pv-empty{padding:18px;text-align:center;color:#55717a;font-size:13px}
@media(max-width:600px){.pv-art{padding:5px}.pv-controls button{font-size:12px;padding:7px 10px}}
</style>
