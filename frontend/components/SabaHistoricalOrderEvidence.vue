<script setup>
import {ref,onMounted,watch} from 'vue'
const props=defineProps({shop:{type:String,required:true},month:{type:String,required:true},date:String})
const state=ref(null);let seq=0
async function load(){const n=++seq;state.value=null;try{const x=await $fetch('/api/planning/saba-order-evidence',{query:{workshop:props.shop,month:props.month,...(props.date?{date:props.date}:{})},cache:'no-store',retry:0});if(n===seq&&x.productionEffect!==true)state.value=x}catch{}}
onMounted(load);watch(()=>[props.shop,props.month,props.date],load)
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(v)
</script>
<template><details v-if="state?.rows?.length" class="order-evidence"><summary>سوابق سفارش تولید تکمیلی · {{fa(state.rows.length)}} سفارش</summary><p>مقدار درخواست‌شده، نه تولید انجام‌شده؛ برای تطبیق سابقه. در اهداف یا موجودی محاسبه نمی‌شود.</p><div v-for="r in state.rows" :key="r.id" class="entry"><span>{{r.date}} · {{r.name}} · شماره سفارش {{r.orderNumber}}<small>کد {{r.code}} · وضعیت سند {{r.statusRaw??'نامعلوم'}}</small></span><strong>{{fa(r.quantity)}} {{r.unit}}</strong></div></details></template>
<style scoped>.order-evidence{background:#fffaf0;border:1px solid #e6d9af;border-radius:10px;padding:12px;margin:12px 0}.entry{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid #ece8d9;padding:8px 0}.entry small{display:block;color:#54655a}</style>
