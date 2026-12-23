<script setup>
import {tehranToday,solar} from '../shared/saba-survey.mjs'
const props=defineProps({shop:{type:Number,required:true}})
const date=ref(tehranToday()),data=ref(null),busy=ref(false),message=ref('')
const fmt=n=>n==null?'نامشخص':new Intl.NumberFormat('fa-IR').format(n)
async function load(){
 busy.value=true;data.value=null
 if(!solar(date.value)){message.value='تاریخ شمسی معتبر نیست.';busy.value=false;return}
 try{data.value=await $fetch('/api/planning/saba-workshop-summary',{query:{workshop:String(props.shop),date:solar(date.value)},retry:0,cache:'no-store'});message.value=''}
 catch{message.value='برای دیدن گزارش‌های ثبت‌شده و آمار تولید، با حساب مجاز همین کارگاه وارد شوید.'}finally{busy.value=false}
}
onMounted(load)
</script>
<template><section class="summary" dir="rtl">
<h2>آمار تولید کارگاه {{shop===1?'۱':'۲'}}</h2>
<p>فقط گزارش‌های ثبت‌شده در سایت؛ گزارش گوگل تا تطبیق جداگانه وارد این جمع نمی‌شود.</p>
<button type="button" @click="load" :disabled="busy">به‌روزرسانی</button><p v-if="message" role="status">{{message}} <a href="/dashboard">ورود به حساب صبا</a></p>
<template v-if="data"><p>امروز: {{data.today}} (تهران)</p><p v-if="!data.totals.length">تولید نهایی ثبت‌شده‌ای برای این کارگاه در دسترس نیست؛ مقدار واقعی نامشخص است.</p>
<div v-else class="scroll"><table><thead><tr><th>کالا</th><th>تولید تأییدشده امروز</th><th>کل تأییدشده ثبت‌شده</th><th>بسته‌بندی امروز در انتظار تأیید</th><th>کل در انتظار تأیید</th></tr></thead><tbody><tr v-for="r in data.totals" :key="r.code+r.unit"><td>{{r.name||r.code}} ({{r.unit}})</td><td>{{fmt(r.approvedToday)}}</td><td>{{fmt(r.approvedTotal)}}</td><td>{{fmt(r.pendingToday)}}</td><td>{{fmt(r.pendingTotal)}}</td></tr></tbody></table></div>
<h3>گزارش‌های ثبت‌شده</h3><label>تاریخ شمسی<input v-model="date" @change="load"></label><p v-if="!data.history.length">در این تاریخ گزارشی در سایت ثبت نشده است.</p>
<p v-if="data.historyTruncated">فقط ۲۰۰ ردیف اخیر روز نمایش داده می‌شود؛ جمع بالا مستقل از این محدودیت است.</p>
<ul><li v-for="(r,i) in data.history" :key="i">{{r.productName||r.productCode}} · {{fmt(r.approvedCount??r.packedQuantity??r.deliveredCount)}} {{r.unit}} · {{r.recordType==='packing-approval'?'تأیید نهایی':r.recordType==='packing-report'?(r.linkedApproved?'بسته‌بندی تأیید شده (در جمع دوباره حساب نشده)':'در انتظار تأیید'):'تحویل کار (غیرنهایی)'}}</li></ul></template>
</section></template>
<style scoped>.scroll{overflow:auto}table{border-collapse:collapse;min-width:500px;width:100%}td,th{padding:.5rem;border-bottom:1px solid #dce5eb;text-align:right}.summary input,.summary button{font:inherit;padding:.6rem;border:1px solid #9fb7bd;border-radius:8px}.summary li{padding:.4rem 0}.summary button{background:#087e83;color:white}</style>
