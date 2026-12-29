<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import {productionProductKind,productionKindTotals} from '../shared/saba-production-product-kind.mjs'
import {paperStatusLabel} from '../shared/saba-paper-registration.mjs'
const props=defineProps({date:String,shop:String,allowedShops:Array,enabled:{type:Boolean,default:true}})
const emit=defineEmits(['loaded'])
const shops=computed(()=>props.allowedShops?.length?props.allowedShops:[props.shop])
const filter=ref(props.shop),data=ref(null),busy=ref(false),error=ref(false)
let seq=0,controller=null
const fa=n=>n==null?'نیازمند بررسی':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n)
const kindTotals=computed(()=>productionKindTotals(data.value?.actual??[]))
const stages={cut:'برش',intermediate:'محصول نیمه‌ساخته',packing:'دوخت / بسته‌بندی',finished:'محصول تکی',other:'سایر مراحل'}
const sourceLabels={receipt:'در سپیدار هم ثبت شده',order:'در سپیدار هم ثبت شده (سفارش تولید)',mixed:'در سپیدار هم ثبت شده؛ بخشی با رسید'}
const labels={pending:'ثبت‌شده توسط کارگاه',registered:'ثبت‌شده',unknown:'ثبت‌شده؛ اطلاعات نیازمند تکمیل',paperPending:'ثبت‌شده؛ اطلاعات نیازمند تکمیل',paperChecked:'ثبت‌شده'}
watch(()=>props.shop,v=>filter.value=v)
async function load(background=false){
 if(import.meta.server)return
 const id=++seq;controller?.abort();if(background!==true)data.value=null;error.value=false;busy.value=false
 if(!props.enabled||!props.date||!shops.value.includes(filter.value)&&!(filter.value==='all'&&shops.value.length===2))return
 controller=new AbortController();busy.value=true
 try{const x=await $fetch('/api/planning/saba-selected-day-production',{query:{date:props.date,workshop:filter.value},signal:controller.signal,timeout:12000,cache:'no-store',retry:0});if(id!==seq)return;if(x.date!==props.date||x.shop!==filter.value||!Array.isArray(x.actual)||!Array.isArray(x.pending))throw Error();data.value=x;emit('loaded',x)}catch{if(id===seq){data.value=null;error.value=true}}finally{if(id===seq)busy.value=false}
}
watch(()=>[props.date,filter.value,props.enabled],load,{immediate:true})
onBeforeUnmount(()=>{seq++;controller?.abort()})
useVisibleLiveRefresh(async()=>{await load(true);return !error.value},{enabled:()=>props.enabled&&!busy.value&&!!props.date,interval:60000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="day-production" aria-label="تولید روز">
  <header><div><h3>محصولات تولیدشده</h3><span dir="ltr">{{date}}</span></div><div><label v-if="props.shop==='all'&&shops.length===2">کارگاه<select v-model="filter" aria-label="کارگاه"><option value="all">همه کارگاه‌ها</option><option v-for="w in shops" :key="w" :value="w">کارگاه {{fa(Number(w))}}</option></select></label></div></header>
  <p v-if="busy&&!data" role="status">در حال دریافت تولید روز…</p>
  <div v-else-if="error" class="retry-line" role="alert"><span>گزارش‌ها دریافت نشد.</span><button type="button" class="refresh" @click="load()">تلاش مجدد</button></div>
  <template v-else-if="data">
   <p v-if="data.future">این تاریخ هنوز نرسیده است.</p>
   <template v-else>
    <p v-if="data.partial" class="caution">بخشی از گزارش‌ها نیازمند بررسی است.</p>
    <p v-if="!data.actual.length&&!data.pending.length">{{data.partial?'اطلاعات کامل این روز در دسترس نیست.':'تولید ثبت‌شده‌ای برای این روز پیدا نشد.'}}</p>
    <div v-if="data.actual.length" class="actual-list"><div v-if="kindTotals.length" class="kind-totals" aria-label="نوع محصولات تولیدشده"><span v-for="k in kindTotals" :key="k.label+k.unit"><b>{{k.label}}</b> {{fa(k.quantity)}} {{k.unit}}</span></div><article v-for="(r,i) in data.actual" :key="i" class="actual-row"><div><strong>{{r.name}}</strong><small>{{r.code}} · {{stages[r.stage]||stages.other}} · {{productionProductKind(r)}} · کارگاه {{fa(Number(r.shop))}}</small><span v-if="r.sepidarStatus" :class="['registered-badge','sepidar-'+r.sepidarStatus]">{{paperStatusLabel[r.sepidarStatus]}}</span><span v-else-if="r.registrationEvidence" class="registered-badge">{{sourceLabels[r.registrationEvidence]}}</span><small v-if="r.registrationMismatch" class="caution">مقدار سفارش و رسید متفاوت است؛ مقدار رسید نمایش داده شده.</small></div><b>{{fa(r.quantity)}} <span v-if="r.quantity!=null">{{r.unit}}</span></b></article></div>
    <div v-if="data.pending.length" class="pending-list"><h4>گزارش‌های ثبت‌شده کارگاه</h4><article v-for="(r,i) in data.pending" :key="i" class="actual-row"><div><strong>{{r.name}}</strong><small>{{r.code}} · {{stages[r.stage]||stages.other}} · کارگاه {{fa(Number(r.shop))}} · {{labels[r.status]}}</small></div><b>{{fa(r.quantity)}} <span v-if="r.quantity!=null">{{r.unit}}</span></b></article><small>این گزارش‌ها در آمار قطعی دوباره جمع نشده‌اند.</small></div>
   </template>
  </template>
 </section>
</template>
<style scoped>
.day-production{margin:14px 0;padding:16px;border:1px solid #d5e8e1;border-radius:16px;background:#fcfffd;color:#16473f;min-width:0}.day-production header,.day-production header>div{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between}.day-production h3,.day-production h4{margin:0;font:inherit;font-weight:800}.day-production header span,.actual-row small,.pending-list>small{font-size:.77rem;color:#557267}.day-production label{font-size:.8rem;display:flex;align-items:center;gap:6px}.day-production select,.refresh{font:inherit;padding:8px;border:1px solid #cfe0d9;border-radius:8px;background:#fff;color:#16473f;min-height:44px}.refresh{cursor:pointer}.actual-list,.pending-list{display:grid;gap:8px;margin-top:12px}.actual-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid #e0eee6;border-radius:10px;background:#fff;min-width:0}.actual-row>div{min-width:0;overflow-wrap:anywhere}.actual-row small{display:block;line-height:1.6}.actual-row b{text-align:end;white-space:nowrap;font-size:.95rem;color:#177453}.pending-list{padding:10px;background:#fffbef;border:1px solid #f1e4be;border-radius:10px}.pending-list .actual-row b,.caution{color:#94641b}@media(max-width:480px){.day-production{padding:10px}.actual-row{gap:7px}.actual-row b{white-space:normal;min-width:72px}}
.registered-badge{display:inline-block;margin-top:4px;padding:3px 8px;border-radius:20px;background:#dff4e8;color:#146b42;font-size:.73rem;font-weight:700}
.registered-badge.sepidar-missing{background:#ffe5e5;color:#9e2626}.registered-badge.sepidar-review{background:#fff1ce;color:#784a00}
.kind-totals{display:flex;flex-wrap:wrap;gap:7px}.kind-totals span{border:1px solid #cfe7d7;background:#eff9f2;border-radius:10px;padding:7px 10px;color:#17643e;font-size:.81rem}.kind-totals b{font-size:.84rem;margin-inline-end:4px}
.retry-line{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#8f4b10}.day-production{overflow-wrap:anywhere}.day-production .kind-totals{display:flex;flex-wrap:wrap;gap:5px}.day-production .kind-totals span{font-size:.77rem}
</style>
