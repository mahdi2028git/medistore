<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {useSabaManagerNavigationScope} from '../composables/useSabaManagerNavigationScope.js'
const navScope=useSabaManagerNavigationScope()
import {validateProductionSnapshot,summarizeProduction} from '../shared/saba-production-review.mjs'
definePageMeta({path:'/dashboard/saba-production-review'})
useHead({title:'عملکرد واقعی و برنامهٔ تولید صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const path='/api/admin/saba-production-review', data=ref(null), pending=ref(null), revision=ref(0), ready=ref(false), busy=ref(false), message=ref(''), workshop=ref('all'), search=ref(''), view=ref('production')
const fmt=n=>n===null?'نامشخص':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n)
const norm=s=>String(s||'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
const selected=computed(()=>pending.value||data.value)
const list=computed(()=>selected.value?.[view.value]||[])
const filtered=computed(()=>list.value.filter(r=>(workshop.value==='all'||r.workshop===workshop.value||(view.value==='consumption'&&selected.value.orders.some(o=>o.id===r.orderId&&o.period===r.period&&o.workshop===workshop.value)))&&norm([r.sku,r.name,r.stream,r.id,r.orderId,r.documentId].join(' ')).includes(norm(search.value))))
const observed=computed(()=>summarizeProduction(selected.value?.production||[]))
const predicted=computed(()=>summarizeProduction(selected.value?.forecasts||[]))
const canImport=computed(()=>ready.value&&!!pending.value&&!busy.value)
async function refresh(){
 busy.value=true;message.value=''
 try{const x=await $fetch(path,{cache:'no-store',retry:0});data.value=x.snapshot;revision.value=x.revision;ready.value=true;pending.value=null}catch{ready.value=false;data.value=null;pending.value=null;message.value='این گزارش فقط برای مدیر برنامه‌ریزی تأییدشدهٔ صبا در دسترس است.'}finally{busy.value=false}
}
onMounted(refresh)
async function upload(e){
 const file=e.target.files?.[0];e.target.value='';pending.value=null;if(!file||!ready.value)return
 try{if(file.size>750000)throw Error('اندازهٔ فایل بیش از حد مجاز است.')
 pending.value=validateProductionSnapshot(JSON.parse(await file.text()));message.value='پیش‌نمایش فایل آماده است؛ هنوز ذخیره نشده.'}catch(err){message.value='فایل معتبر نیست. '+(err?.message||'')}
}
async function save(){
 if(!canImport.value)return
 if(!confirm('گزارش خصوصی جدید جایگزین گزارش ذخیره‌شده شود؟'))return
 busy.value=true;try{const x=await $fetch(path,{method:'POST',body:{snapshot:pending.value,revision:revision.value},retry:0});data.value=x.snapshot;revision.value=x.revision;pending.value=null;message.value='گزارش خصوصی ذخیره شد.'}catch{message.value='ذخیره انجام نشد؛ دسترسی، تاریخ و نسخهٔ گزارش را بررسی کنید.'}finally{busy.value=false}
}
</script>
<template>
<main dir="rtl" class="review">
<header><SabaManagerNav :scope="navScope"/><h1>عملکرد و برنامهٔ تولید صبا</h1><p>دادهٔ ثبت‌شدهٔ سپیدار و سناریوی ظرفیت، جدا از موجودی فروشگاه</p></header>
<p role="status">{{message}}</p>
<button type="button" :disabled="busy" @click="refresh">به‌روزرسانی گزارش</button>
<template v-if="ready">
<section><h2>ورود گزارش خصوصی</h2><p>فایل دادهٔ تطبیق‌شده را انتخاب کنید. ابتدا پیش‌نمایش را بررسی و سپس ذخیره کنید. هیچ تغییری در سپیدار یا موجودی فروشگاه انجام نمی‌شود.</p><input type="file" accept=".json,application/json" :disabled="busy" @change="upload"><button :disabled="!canImport" @click="save">ذخیره گزارش خصوصی</button><button v-if="pending" @click="pending=null">لغو پیش‌نمایش</button></section>
<template v-if="selected">
<p>مبنای گزارش: {{selected.asOf}} · {{pending?'پیش‌نمایش':'ذخیره‌شده'}}</p>
<section><h2>رسیدهای تولید گزارش‌شده (نه تأیید بسته‌بندی)</h2><p>کارگاه‌ها، نوع محصول و واحدها هرگز با یکدیگر جمع نمی‌شوند.</p><div class="cards"><div v-for="(r,i) in observed" :key="i"><b>کارگاه {{r.workshop}} · {{r.month}}</b><p>{{r.stream}}</p><strong>{{fmt(r.quantity)}} {{r.unit}}</strong></div></div></section>
<section><h2>سناریوی برنامهٔ تولید ماهانه</h2><p>پیشنهاد بر اساس عملکرد گذشته است؛ ظرفیت قطعی فقط بعد از ثبت نیروی انسانی، دستگاه، سفارش و مواد تعیین می‌شود.</p><div v-if="predicted.length" class="cards"><div v-for="(r,i) in predicted" :key="i"><b>کارگاه {{r.workshop}} · {{r.month}}</b><p>{{r.stream}}</p><strong>{{r.unknown?'حداقل برآورد '+fmt(r.quantity)+'؛ موارد نامشخص '+fmt(r.unknown):fmt(r.quantity)}} {{r.unit}}</strong></div></div><p v-else>هنوز برآورد ثبت نشده است.</p></section>
<section><h2>جزئیات تطبیق و برنامه</h2><div class="controls"><select v-model="view"><option value="production">رسید تولید</option><option value="forecasts">سناریوی برنامه</option><option value="orders">سفارش تولید</option><option value="consumption">خروج مصرف مواد</option><option value="discrepancies">مغایرت‌ها</option></select><select v-model="workshop"><option value="all">همه کارگاه‌ها</option><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select><input v-model="search" placeholder="جستجوی نام یا کد کالا و شماره سند"></div>
<p>{{fmt(filtered.length)}} ردیف</p><div class="scroll"><table><thead><tr><th>شناسه / کالا</th><th>کارگاه / دوره</th><th>مقدار</th><th>جزئیات</th></tr></thead><tbody><tr v-for="(r,i) in filtered" :key="i"><td>{{r.name}}<br><small>{{r.sku}}</small></td><td>{{r.workshop?'کارگاه '+r.workshop:''}}<br>{{r.month||r.date||r.period}}</td><td>{{fmt(r.quantity===undefined?r.bookQuantity:r.quantity)}} {{r.unit}}</td><td>{{r.stream||r.note||''}}<br v-if="r.id||r.orderId"> {{r.id||r.orderId||''}} {{r.documentId?' / '+r.documentId:''}}<span v-if="r.expectedQuantity!==undefined"> / مقدار مورد انتظار: {{fmt(r.expectedQuantity)}}</span></td></tr></tbody></table></div></section>
</template><p v-else>هنوز گزارشی وارد نشده است.</p>
</template><SabaManagerNav :scope="navScope" mode="footer"/></main>
</template>
<style scoped>
.review{max-width:1100px;margin:auto;padding:1rem;color:#173844}.review header{margin-bottom:1rem}.review section{margin:1rem 0;padding:1rem;border:1px solid #cadade;border-radius:12px;background:#fff}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:.8rem}.cards div{background:#eef6f5;padding:1rem;border-radius:10px}.cards strong{display:block;font-size:1.3rem}.controls{display:flex;gap:.7rem;flex-wrap:wrap}.review input,.review select,.review button{font:inherit;padding:.6rem;border-radius:6px;border:1px solid #9fb7bd;margin:.3rem}.review button{background:#087e83;color:#fff}.review button:disabled{opacity:.5}.scroll{overflow:auto}table{border-collapse:collapse;min-width:580px;width:100%}td,th{padding:.6rem;border-bottom:1px solid #dde7e9;text-align:right}small{color:#596f78}
</style>
