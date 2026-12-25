<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {manualTargetSchedule} from '../shared/saba-product-targets.mjs'
import {tehranToday} from '../shared/saba-survey.mjs'
const props=defineProps({month:String,shop:String,day:String})
const state=ref(null),failed=ref(false);let seq=0
async function load(){const n=++seq;state.value=null;failed.value=false;try{const data=await $fetch('/api/planning/saba-product-targets',{query:{month:props.month,workshop:props.shop},cache:'no-store',retry:0});if(n===seq&&data.month===props.month&&data.shop===props.shop)state.value=data}catch{if(n===seq)failed.value=true}}
onMounted(load);watch(()=>[props.month,props.shop],load)
const schedule=computed(()=>state.value?manualTargetSchedule(state.value.rows.map(r=>({...r,quantity:state.value.effective?.find(x=>x.code===r.code&&x.unit===r.unit)?.quantity??r.quantity})),props.month,state.value.closed):null)
const totals=computed(()=>['عدد','ست'].map(unit=>{const rows=state.value?.rows.filter(r=>r.unit===unit)??[];const scheduled=schedule.value?.rows.filter(r=>r.unit===unit)??[];const daily=scheduled.map(r=>r.byDay?.find(d=>d.date===props.day)?.qty).filter(Number.isFinite);return {unit,models:rows.length,monthly:scheduled.length?scheduled.reduce((n,r)=>n+r.quantity,0):rows.reduce((n,r)=>n+r.quantity,0),daily:props.day>=tehranToday()&&daily.length?daily.reduce((n,v)=>n+v,0):null}}).filter(r=>r.models))
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR').format(v)
</script>
<template><section v-if="state?.rows.length" class="product-targets"><h3>اهداف تولید تعیین‌شده</h3><p>هدف ماه با لحاظ سفارش‌های موجود و سهم پیشنهادی روز کاری؛ برنامه تخصیص ظرفیت تأییدشده جداست.</p><div v-for="r in totals" :key="r.unit">{{fa(r.models)}} کالا · هدف ماه {{fa(r.monthly)}} {{r.unit}} · سهم پیشنهادی روز {{fa(r.daily)}}</div><details><summary>جزئیات اهداف</summary><div class="table-wrap"><table><thead><tr><th>کالا</th><th>هدف ماه</th><th>سهم پیشنهادی روز</th></tr></thead><tbody><tr v-for="r in schedule?.rows?.length?schedule.rows:state.rows" :key="r.code"><td>{{r.name}}</td><td>{{fa(r.quantity)}} {{r.unit}}</td><td>{{fa(day>=tehranToday()?r.byDay?.find(d=>d.date===day)?.qty:null)}} {{r.unit}}</td></tr></tbody></table></div></details></section><p v-else-if="failed">هدف‌های تعیین‌شده دریافت نشد.</p></template>
<style scoped>.product-targets{padding:14px;border:1px solid #dfece7;border-radius:12px;background:white;margin:12px 0}.product-targets p{color:#48685f}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;min-width:320px}th,td{text-align:right;padding:8px;border-bottom:1px solid #e3ebe6}</style>
