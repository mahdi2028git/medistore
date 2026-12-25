<script setup>
import {ref,shallowRef,nextTick,onBeforeUnmount,watch} from 'vue'
import {addAddressGpsControl} from '../shared/address-gps-control.mjs'
const props=defineProps({latitude:{type:Number,default:null},longitude:{type:Number,default:null},disabled:Boolean})
const emit=defineEmits(['select'])
const container=ref(null),opened=ref(false),loading=ref(false),ready=ref(false),message=ref(''),candidate=shallowRef(null),locating=ref(false),tileFailure=ref(false)
let map=null,L=null,marker=null,gpsControl=null,generation=0,gpsRequest=0
watch([()=>props.disabled,locating],([disabled,busy])=>gpsControl?.update(disabled,busy))
const valid=(lat,lng)=>typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180
const round=n=>Math.round(n*1e6)/1e6
const hasSaved=()=>valid(props.latitude,props.longitude)
function selectCandidate(lat,lng){
 if(!map||!valid(lat,lng))return
 candidate.value={latitude:round(lat),longitude:round(lng)}
 if(marker)marker.setLatLng([lat,lng])
 else marker=L.circleMarker([lat,lng],{radius:10,color:'#fff',weight:3,fillColor:'#b91c1c',fillOpacity:1}).addTo(map)
}
async function openMap(){
 if(opened.value||props.disabled)return
 const token=++generation
 opened.value=true;loading.value=true;message.value='';tileFailure.value=false
 await nextTick()
 try{
  const [leaflet]=await Promise.all([import('leaflet'),import('leaflet/dist/leaflet.css')])
  if(token!==generation||!container.value)return
  L=leaflet.default||leaflet
  map=L.map(container.value,{scrollWheelZoom:false,worldCopyJump:true,minZoom:3,maxZoom:18}).setView(hasSaved()?[props.latitude,props.longitude]:[32.42,53.68],hasSaved()?16:5)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',referrerPolicy:'strict-origin-when-cross-origin',keepBuffer:1,updateWhenIdle:true}).on('tileerror',()=>{tileFailure.value=true}).on('tileload',()=>{tileFailure.value=false}).addTo(map)
  map.on('click',e=>{if(props.disabled)return;++gpsRequest;locating.value=false;message.value='';const p=e.latlng.wrap();selectCandidate(p.lat,p.lng)})
  gpsControl=addAddressGpsControl(L,map,locate)
  gpsControl.update(props.disabled,locating.value)
  if(hasSaved())selectCandidate(props.latitude,props.longitude)
  ready.value=true
  await nextTick();if(token===generation)map?.invalidateSize()
 }catch{
  if(token===generation){gpsControl?.remove();gpsControl=null;map?.remove();map=null;ready.value=false;message.value='نقشه باز نشد. نشانی نوشتاری را وارد کنید یا دوباره تلاش کنید.'}
 }finally{if(token===generation)loading.value=false}
}
function selectCenter(){
 if(!map||props.disabled)return
 ++gpsRequest;locating.value=false;message.value=''
 const p=map.getCenter().wrap();selectCandidate(p.lat,p.lng)
}
function locate(){
 if(!ready.value||props.disabled||locating.value)return
 if(!navigator.geolocation){message.value='مکان‌یابی در این دستگاه در دسترس نیست. روی نقشه نقطه را انتخاب کنید.';return}
 const request=++gpsRequest
 locating.value=true;message.value=''
 navigator.geolocation.getCurrentPosition(position=>{
  if(request!==gpsRequest||!map)return
  locating.value=false
  const {latitude,longitude}=position.coords
  if(!valid(latitude,longitude)){message.value='مکان‌یابی معتبر نبود. نقطه را دستی انتخاب کنید.';return}
  map.setView([latitude,longitude],17)
  selectCandidate(latitude,longitude)
  message.value='این موقعیت تقریبی دستگاه است؛ محل دقیق تحویل را روی نقشه بررسی و تأیید کنید.'
 },()=>{
  if(request!==gpsRequest)return
  locating.value=false;message.value='دسترسی به موقعیت ممکن نشد. نقطه را دستی روی نقشه انتخاب کنید.'
 },{enableHighAccuracy:true,timeout:12000,maximumAge:0})
}
function closeMap(){
 ++generation;++gpsRequest;gpsControl?.remove();gpsControl=null;map?.remove();map=null;marker=null;L=null
 candidate.value=null;opened.value=false;ready.value=false;loading.value=false;locating.value=false;message.value='';tileFailure.value=false
}
function confirm(){
 if(props.disabled||!candidate.value)return
 emit('select',candidate.value);closeMap()
}
function clear(){
 if(props.disabled)return
 closeMap();emit('select',{latitude:null,longitude:null})
}
onBeforeUnmount(closeMap)
</script>
<template>
 <div class="location-picker">
  <h3>موقعیت دقیق روی نقشه (اختیاری)</h3>
  <p>نشانی نوشتاری را هم وارد کنید. با بازکردن نقشه، سرویس نقشه محدودهٔ مشاهده‌شده را دریافت می‌کند؛ متن نشانی شما به آن ارسال نمی‌شود.</p>
  <p v-if="hasSaved()" role="status">نقطهٔ انتخابی آمادهٔ ذخیره است. برای ثبت نهایی، «ذخیره اطلاعات» را بزنید.</p>
  <div class="location-actions" v-if="!opened">
   <button type="button" class="secondary" :disabled="disabled" @click="openMap">{{hasSaved()?'ویرایش موقعیت روی نقشه':'انتخاب روی نقشه'}}</button>
   <button v-if="hasSaved()" type="button" class="secondary" :disabled="disabled" @click="clear">حذف موقعیت</button>
  </div>
  <div v-if="opened">
   <p v-if="loading" role="status">در حال بازکردن نقشه…</p>
   <div ref="container" class="location-map" role="region" aria-label="نقشه انتخاب محل تحویل" :class="{'map-loading':!ready}"></div>
   <template v-if="ready">
    <p>روی محل تحویل بزنید، مرکز نقشه را انتخاب کنید یا دکمهٔ GPS داخل نقشه را بزنید.</p>
    <p v-if="tileFailure" role="status">بخشی از نقشه در دسترس نیست. نشانی نوشتاری همچنان قابل ذخیره است.</p>
    <div class="location-actions">

     <button type="button" class="secondary" :disabled="disabled" @click="selectCenter">انتخاب مرکز نقشه</button>
     <button type="button" :disabled="disabled||!candidate" @click="confirm">تأیید نقطهٔ تحویل</button>
    </div>
   </template>
   <p v-if="message" role="status">{{message}}</p>
   <button type="button" class="secondary" @click="closeMap">بستن نقشه بدون تغییر</button>
  </div>
 </div>
</template>
<style scoped>
.location-picker{border:1px solid #d5e5e8;border-radius:12px;padding:.65rem;min-width:0;width:100%;max-width:100%;box-sizing:border-box;overflow:hidden;background:transparent;margin-block:.6rem}
.location-picker h3{font-size:1rem;margin:0 0 .4rem}.location-picker p{font-size:.875rem;line-height:1.75;color:#31576a;margin:.5rem 0}
.location-map{height:clamp(180px,32vh,255px);width:100%;max-width:100%;min-width:0;box-sizing:border-box;overflow:hidden;position:relative;z-index:0;isolation:isolate;border-radius:8px;direction:ltr;background:transparent}
.location-map :deep(.location-gps-button){display:flex;align-items:center;justify-content:center;gap:.25rem;min-height:44px;min-width:66px;padding:0 .55rem;border:0;border-radius:3px;background:rgba(255,255,255,.92);color:#075b59;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer;white-space:nowrap;box-shadow:none}
.location-map :deep(.location-gps-button:disabled){opacity:.7;cursor:default}
.location-map :deep(.location-gps-button:focus-visible){outline:2px solid #075b59;outline-offset:-3px}
.location-map :deep(.leaflet-control-attribution){max-width:calc(100% - 8px);white-space:normal;overflow-wrap:anywhere}
.location-map.map-loading{height:1px;visibility:hidden}
.location-actions{display:flex;flex-wrap:wrap;gap:.45rem;margin-block:.6rem}
.location-actions button,.location-picker button{min-height:44px;white-space:normal;max-width:100%}
</style>
