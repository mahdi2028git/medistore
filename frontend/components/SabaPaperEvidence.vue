<script setup>
import {ref,watch,onMounted} from 'vue'
const props=defineProps({shop:{type:String,required:true},date:{type:String,required:true}})
const result=ref(null),failed=ref(false);let seq=0
async function load(){const n=++seq;result.value=null;failed.value=false;try{const x=await $fetch('/api/planning/saba-paper-reports',{query:{summary:1,workshop:props.shop,date:props.date},cache:'no-store',retry:0});if(n===seq)result.value=x}catch{if(n===seq)failed.value=true}}
onMounted(load);watch(()=>[props.shop,props.date],load)
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d])
</script>
<template><aside v-if="result?.count||result?.monthOnly" class="paper-evidence"><template v-if="result.count"><strong>مستندات کاغذی این روز</strong><span>{{fa(result.count)}} صفحه · {{fa(result.pending)}} در انتظار بررسی · {{fa(result.checked)}} بررسی‌شده</span><a :href="'/dashboard/saba-paper-reports?workshop='+shop+'&date='+encodeURIComponent(date)">بررسی مستندات</a></template><template v-if="result.monthOnly"><strong>{{fa(result.monthOnly)}} صفحه این ماه با روز نامشخص</strong><a :href="'/dashboard/saba-paper-reports?workshop='+shop+'&month='+encodeURIComponent(date.slice(0,7))+'&precision=month'">مستندات ماه بدون تاریخ روز</a></template><small>این صفحات هنوز به تولید ثبت‌شده اضافه نشده‌اند.</small></aside></template>
<style scoped>.paper-evidence{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff9e8;border:1px solid #e6d9af;border-radius:10px;padding:12px;margin:12px 0}.paper-evidence a{color:#176d3f}.paper-evidence small{flex-basis:100%}</style>
