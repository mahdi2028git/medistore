<script setup>
import {cutCheck} from '../shared/saba-cutting.mjs'
import {digits,tehranToday,solar} from '../shared/saba-survey.mjs'
definePageMeta({path:'/dashboard/saba-cutting-daily'})
useHead({title:'ثبت روزانه برش کارگاه ۱',meta:[{name:'robots',content:'noindex,nofollow'}]})
const path='/api/planning/saba-cutting',date=ref(tehranToday()),catalog=ref([]),rows=ref([]),team=ref(false),ready=ref(false),busy=ref(false),message=ref(''),productSearch=ref(''),materialSearch=ref(''),ack=ref(false)
const blank=()=>({productCode:'',materialCode:'',cutCount:'',consumedMeters:'',wasteMeters:'',cutLengths:'',rollCount:'',rollMeters:'',variableRollMeters:''})
const draft=ref(blank()),pending=ref(null),truncated=ref(false)
const norm=v=>digits(v).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
const products=computed(()=>catalog.value.filter(g=>norm(g.name+' '+g.code).includes(norm(productSearch.value))||g.code===draft.value.productCode))
const materials=computed(()=>catalog.value.filter(g=>norm(g.name+' '+g.code).includes(norm(materialSearch.value))||g.code===draft.value.materialCode))
const fmt=n=>n==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n)
const number=v=>{const s=digits(v).trim().replace(/٫/g,'.');return /^\d+(\.\d{1,3})?$/.test(s)?Number(s):null}
const form=computed(()=>{const d=draft.value,parts=d.variableRollMeters.trim().split(/[،,;؛\n]+/).map(s=>s.trim()).filter(Boolean);return {workshop:'1',station:'11',date:solar(date.value),productCode:d.productCode,materialCode:d.materialCode,cutCount:number(d.cutCount),consumedMeters:number(d.consumedMeters),wasteMeters:number(d.wasteMeters),cutLengths:number(d.cutLengths),rollCount:number(d.rollCount),rollMeters:parts.length?null:number(d.rollMeters),variableRollMeters:parts.map(number)}})
const reportable=computed(()=>!!form.value.productCode&&!!form.value.date&&['cutCount','cutLengths','rollCount'].every(k=>Number.isSafeInteger(form.value[k])&&form.value[k]>=0)&&['consumedMeters','wasteMeters'].every(k=>form.value[k]!==null)&&form.value.variableRollMeters.every(x=>x!==null)&&(!form.value.variableRollMeters.length?form.value.rollMeters!==null||form.value.rollCount===0:!draft.value.rollMeters.trim()))
const flags=computed(()=>reportable.value?cutCheck(form.value):null)
watch(()=>JSON.stringify(form.value),()=>{ack.value=false})
const totals=computed(()=>{const sums=new Map();for(const r of rows.value){const key=JSON.stringify([r.productCode,r.materialCode]),p=sums.get(key)||{productName:r.productName,materialName:r.materialName,count:0,consumed:0,waste:0,lengths:0,rolls:0};p.count+=r.cutCount;p.consumed+=r.consumedMeters;p.waste+=r.wasteMeters;p.lengths+=r.cutLengths;p.rolls+=r.rollCount;sums.set(key,p)}return [...sums.values()]})
async function load(){
 if(busy.value)return
 if(!solar(date.value)){message.value='تاریخ شمسی معتبر نیست.';return}
 busy.value=true;message.value='';try{const x=await $fetch(path,{query:{date:solar(date.value)},cache:'no-store',retry:0});date.value=x.date;catalog.value=x.catalog;rows.value=x.rows;team.value=x.team;truncated.value=x.truncated;ready.value=true}catch{rows.value=[];catalog.value=[];ready.value=false;message.value='گزارش فقط برای اعضای فعال کارگاه ۱ و مدیر برنامه‌ریزی صبا در دسترس است.'}finally{busy.value=false}
}
onMounted(load)
async function submit(){
 if(!reportable.value||busy.value||(flags.value.flags.length&&!ack.value))return
 const row=form.value,key=JSON.stringify(row)
 if(pending.value?.key!==key)pending.value={key,id:crypto.randomUUID()}
 busy.value=true;message.value=''
 try{await $fetch(path,{method:'POST',body:{...row,id:pending.value.id},retry:0});draft.value=blank();productSearch.value='';materialSearch.value='';pending.value=null;message.value='ردیف ثبت شد.'}catch(e){message.value=e.data?.message||'ثبت انجام نشد؛ دوباره تلاش کنید.';return}finally{busy.value=false}
 await load();if(ready.value)message.value='ردیف ثبت شد.'
}
</script>
<template>
<main class="cut" dir="rtl">
<header><NuxtLink to="/dashboard/planning">میز کار صبا</NuxtLink><h1>ثبت روزانه برش کارگاه ۱</h1><p>ایستگاه ۱۱ · انبار برش‌کار البسه یک‌بار مصرف</p></header>
<p role="status">{{message}}</p>
<label>تاریخ شمسی<input v-model="date" placeholder="۱۴۰۵/۱۰/۰۱" @change="load"></label><button @click="load" :disabled="busy">دریافت گزارش روز</button>
<template v-if="ready">
<section><h2>افزودن ردیف برش</h2><p>مقدار واقعی را از دفتر ثبت کنید. مقدار برش، تولید نهایی نیست و موجودی یا سند مصرف حسابداری را تغییر نمی‌دهد. گزارش اولیهٔ کارگاه است؛ تأیید سرپرست جداگانه لازم است.</p><form @submit.prevent="submit"><div class="grid">
<label>جستجوی نام یا کد کالا<input v-model="productSearch" placeholder="مثلاً شلوار یا گان"></label>
<label>کالای برش‌خورده<select v-model="draft.productCode" required><option value="">انتخاب کالا</option><option v-for="g in products" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>جستجوی مادهٔ مصرفی (اختیاری)<input v-model="materialSearch" placeholder="مثلاً اسپان"></label>
<label>ماده مصرفی (اختیاری)<select v-model="draft.materialCode"><option value="">ثبت نشده</option><option v-for="g in materials" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>تعداد برش‌خورده (تعداد صحیح)<input v-model="draft.cutCount" inputmode="numeric" required></label>
<label>متراژ مصرف واقعی (متر)<input v-model="draft.consumedMeters" inputmode="decimal" required></label>
<label>ضایعات (متر)<input v-model="draft.wasteMeters" inputmode="decimal" required></label>
<label>تعداد قد<input v-model="draft.cutLengths" inputmode="numeric" required></label>
<label>تعداد طاقه<input v-model="draft.rollCount" inputmode="numeric" required></label>
<label>متراژ هر طاقه (متر؛ اگر یکسان)<input v-model="draft.rollMeters" inputmode="decimal"></label>
<label>طول جداگانهٔ طاقه‌ها در صورت متفاوت بودن (متر)<textarea v-model="draft.variableRollMeters" placeholder="مثلاً ۲۰۰، ۱۹۸، ۲۰۵"></textarea></label>
</div><p v-if="flags">جمع متراژ طاقه‌ها: {{fmt(flags.rollTotal)}} متر (جدا از مصرف واقعی)</p><div v-if="flags?.flags.length" class="warn"><p v-for="w in flags.flags" :key="w">{{w}}</p><label><input type="checkbox" v-model="ack"> مغایرت را دیدم؛ اعداد واقعی بدون تغییر ذخیره شوند.</label></div>
<button :disabled="!reportable||busy||(flags?.flags.length&&!ack)">ثبت ردیف برش</button></form></section>
<section><h2>گزارش روز {{date}}</h2><p>{{team?'همه گزارش‌های ایستگاه برش کارگاه ۱':'ردیف‌های ثبت‌شده توسط شما'}} · {{fmt(rows.length)}} ردیف</p><p v-if="truncated" class="warn">بیش از ۵۰۰ ردیف وجود دارد؛ جمع‌ها فقط مربوط به ردیف‌های نمایش‌داده‌شده‌اند.</p>
<div class="scroll"><table><thead><tr><th>کالا / ماده</th><th>تعداد برش</th><th>مصرف (متر)</th><th>ضایعات (متر)</th><th>تعداد قد</th><th>تعداد طاقه</th><th>بررسی متراژ</th></tr></thead><tbody><tr v-for="r in rows" :key="r.id"><td>{{r.productName}}<br><small>{{r.materialName||'ماده ثبت نشده'}}</small></td><td>{{fmt(r.cutCount)}}</td><td>{{fmt(r.consumedMeters)}}</td><td>{{fmt(r.wasteMeters)}}</td><td>{{fmt(r.cutLengths)}}</td><td>{{fmt(r.rollCount)}}</td><td>{{fmt(r.rollTotal)}} متر <p v-for="w in r.flags" :key="w" class="warn">{{w}}</p></td></tr></tbody></table></div>
<h3>جمع‌های روزانه به تفکیک کالا و ماده</h3><p v-for="(r,i) in totals" :key="i">{{r.productName}} · {{r.materialName||'ماده نامشخص'}} · {{fmt(r.count)}} برش · {{fmt(r.consumed)}} متر مصرف · {{fmt(r.waste)}} متر ضایعات · {{fmt(r.lengths)}} قد · {{fmt(r.rolls)}} طاقه</p>
<NuxtLink v-if="team" to="/dashboard/saba-production-review">گزارش رسید تولید و سناریوی برنامهٔ ماهانه</NuxtLink></section>
</template></main>
</template>
<style scoped>.cut{max-width:1050px;margin:auto;padding:1rem;color:#173844}.cut section{padding:1rem;background:#fff;border:1px solid #cadade;border-radius:12px;margin:1rem 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.grid label{display:flex;flex-direction:column}.cut input,.cut select,.cut textarea,.cut button{font:inherit;padding:.6rem;min-width:0;border:1px solid #9fb7bd;border-radius:6px}.cut button{background:#087e83!important;color:white}.cut button:disabled{opacity:.5}.warn{background:#fff3dc;padding:6px;border-radius:4px}.scroll{overflow:auto}table{border-collapse:collapse;min-width:650px;width:100%}td,th{padding:.6rem;text-align:right;border-bottom:1px solid #dde7e9}small{color:#596f78}</style>
