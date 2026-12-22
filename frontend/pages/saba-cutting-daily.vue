<script setup>
import {cutCheck,validateStationRow,units} from '../shared/saba-cutting.mjs'
import {digits,tehranToday,solar} from '../shared/saba-survey.mjs'
definePageMeta({path:'/dashboard/saba-daily-report',alias:['/dashboard/saba-cutting-daily']})
useHead({title:'ثبت گزارش روزانه صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const path='/api/planning/saba-cutting',date=ref(tehranToday()),catalog=ref([]),rows=ref([]),stations=ref([]),team=ref(false),canApprove=ref(false),ready=ref(false),busy=ref(false),message=ref(''),productSearch=ref(''),materialSearch=ref(''),ack=ref(false),viewStation=ref('')
const blank=()=>({station:'',recordType:'handoff',reportReference:'',productCode:'',materialCode:'',unit:'',deliveredCount:'',approvedCount:'',consumedMeters:'',wasteMeters:'',cutLengths:'',rollCount:'',rollMeters:'',variableRollMeters:''})
const draft=ref(blank()),pending=ref(null),truncated=ref(false)
const selected=computed(()=>stations.value.find(s=>s.code===draft.value.station))
const isApproval=computed(()=>draft.value.recordType==='packing-approval')
const norm=v=>digits(v).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
const products=computed(()=>catalog.value.filter(g=>norm(g.name+' '+g.code).includes(norm(productSearch.value))||g.code===draft.value.productCode))
const materials=computed(()=>catalog.value.filter(g=>norm(g.name+' '+g.code).includes(norm(materialSearch.value))||g.code===draft.value.materialCode))
const fmt=n=>n==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n)
const number=v=>{const s=digits(v).trim().replace(/٫/g,'.');return /^\d+(\.\d{1,3})?$/.test(s)?Number(s):null}
const form=computed(()=>{const d=draft.value,parts=d.variableRollMeters.trim().split(/[،,;؛\n]+/).map(s=>s.trim()).filter(Boolean),approval=isApproval.value;return {workshop:selected.value?.workshop,station:d.station,recordType:d.recordType,reportReference:d.reportReference,date:solar(date.value),productCode:d.productCode,materialCode:approval?'':d.materialCode,unit:d.unit,deliveredCount:approval?null:number(d.deliveredCount),approvedCount:approval?number(d.approvedCount):null,consumedMeters:approval?null:number(d.consumedMeters),wasteMeters:approval?null:number(d.wasteMeters),cutLengths:approval?null:number(d.cutLengths),rollCount:approval?null:number(d.rollCount),rollMeters:approval||parts.length?null:number(d.rollMeters),variableRollMeters:approval?[]:parts.map(number)}})
const reportable=computed(()=>!!validateStationRow({...form.value,id:'00000000-0000-4000-8000-000000000000'},tehranToday(),{allowed:stations.value.map(s=>s.workshop),approve:canApprove.value})&&(isApproval.value||(['consumedMeters','wasteMeters','cutLengths','rollCount','rollMeters'].every(k=>!draft.value[k].trim()||number(draft.value[k])!==null)&&(!draft.value.variableRollMeters.trim()||!draft.value.rollMeters.trim()))))
const flags=computed(()=>reportable.value?cutCheck(form.value):null)
watch(()=>JSON.stringify(form.value),()=>{ack.value=false})
function setStation(){draft.value.recordType='handoff'}
const visible=computed(()=>rows.value.filter(r=>!viewStation.value||r.station===viewStation.value))
const stationName=code=>stations.value.find(s=>s.code===code)?.name||('انبار '+code)
const stageTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='handoff')){const key=JSON.stringify([r.workshop,r.station,r.productCode,r.unit]),p=sums.get(key)||{workshop:r.workshop,station:r.station,productName:r.productName,unit:r.unit,quantity:0};p.quantity+=r.deliveredCount;sums.set(key,p)}return [...sums.values()]})
const approvedTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='packing-approval')){const key=JSON.stringify([r.workshop,r.productCode,r.unit]),p=sums.get(key)||{workshop:r.workshop,productName:r.productName,unit:r.unit,quantity:0};p.quantity+=r.approvedCount;sums.set(key,p)}return [...sums.values()]})
const materialTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='handoff')){const key=JSON.stringify([r.workshop,r.station,r.materialCode||null]),p=sums.get(key)||{workshop:r.workshop,station:r.station,materialName:r.materialName,consumed:0,waste:0,missing:0};if(r.consumedMeters!==null)p.consumed+=r.consumedMeters;if(r.wasteMeters!==null)p.waste+=r.wasteMeters;if(r.consumedMeters===null||r.wasteMeters===null)p.missing++;sums.set(key,p)}return [...sums.values()]})
async function load(){
 if(busy.value)return;if(!solar(date.value)){message.value='تاریخ شمسی معتبر نیست.';return}
 busy.value=true;message.value=''
 try{const x=await $fetch(path,{query:{date:solar(date.value)},cache:'no-store',retry:0});date.value=x.date;catalog.value=x.catalog;rows.value=x.rows;stations.value=x.stations;team.value=x.team;canApprove.value=x.canApprove;truncated.value=x.truncated;ready.value=true}catch{rows.value=[];catalog.value=[];stations.value=[];ready.value=false;message.value='ورود عضو فعال کارگاه یا مدیر برنامه‌ریزی صبا لازم است.'}finally{busy.value=false}
}
onMounted(load)
async function submit(){
 if(!reportable.value||busy.value||(flags.value.flags.length&&!ack.value))return
 const row=form.value,key=JSON.stringify(row)
 if(pending.value?.key!==key)pending.value={key,id:crypto.randomUUID()}
 busy.value=true;message.value=''
 try{await $fetch(path,{method:'POST',body:{...row,id:pending.value.id},retry:0});draft.value={...blank(),station:draft.value.station};productSearch.value='';materialSearch.value='';pending.value=null;message.value='ردیف ثبت شد.'}catch(e){message.value=e.data?.message||'ثبت انجام نشد؛ دوباره تلاش کنید.';return}finally{busy.value=false}
 await load();if(ready.value)message.value='ردیف ثبت شد.'
}
</script>
<template>
<main class="daily" dir="rtl">
<header><NuxtLink to="/dashboard/planning">میز کار صبا</NuxtLink><h1>ثبت گزارش روزانه</h1><p>هر انبار، یک ایستگاه کاری · گزارش ساده و جداگانهٔ کارگاه‌ها</p></header>
<p role="status">{{message}}</p>
<label>تاریخ شمسی<input v-model="date" placeholder="۱۴۰۵/۱۰/۰۱" @change="load"></label><button @click="load" :disabled="busy">دریافت گزارش روز</button>
<template v-if="ready">
<section><h2>افزودن گزارش</h2><form @submit.prevent="submit">
<label class="station">۱. انتخاب انبار / ایستگاه
<select v-model="draft.station" @change="setStation" required><option value="">ابتدا انبار محل کار را انتخاب کنید</option><option v-for="s in stations" :key="s.code" :value="s.code">کارگاه {{s.workshop}} · {{s.code}} · {{s.name}}</option></select></label>
<template v-if="selected">
<p>۲. مشخصات کالا و گزارش</p>
<div class="grid"><label>شناسه یکتای ردیف گزارش / شماره دفتر و ردیف یا بسته<input v-model.trim="draft.reportReference" required maxlength="64"></label>
<label>نوع گزارش<select v-model="draft.recordType"><option value="handoff">مقدار کار تحویل‌شده در ایستگاه</option><option v-if="selected.packing&&canApprove" value="packing-approval">تأیید نهایی بسته‌بندی</option></select></label>
<label>جستجوی نام یا کد کالا<input v-model="productSearch" placeholder="مثلاً شلوار یا گان"></label><label>کالا<select v-model="draft.productCode" required><option value="">انتخاب کالا</option><option v-for="g in products" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>واحد<select v-model="draft.unit" required><option value="">واحد را تعیین کنید</option><option v-for="u in units" :key="u">{{u}}</option></select></label>
<label v-if="isApproval">تعداد نهایی تأییدشده پس از بسته‌بندی<input v-model="draft.approvedCount" inputmode="numeric" required></label>
<label v-else>تعداد کار تحویل‌شده در ایستگاه<input v-model="draft.deliveredCount" inputmode="numeric" required></label></div>
<template v-if="!isApproval"><p>۳. مصرف واقعی مواد و جزئیات طاقه (متر)</p>
<div class="grid"><label>جستجوی مادهٔ مصرفی (اختیاری)<input v-model="materialSearch" placeholder="مثلاً اسپان"></label><label>ماده مصرفی (اختیاری)<select v-model="draft.materialCode"><option value="">ثبت نشده</option><option v-for="g in materials" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>متراژ مصرف واقعی (متر)<input v-model="draft.consumedMeters" inputmode="decimal" :required="selected.cut"></label>
<label>ضایعات (متر)<input v-model="draft.wasteMeters" inputmode="decimal" :required="selected.cut"></label>
<label>تعداد قد<input v-model="draft.cutLengths" inputmode="numeric" :required="selected.cut"></label><label>تعداد طاقه<input v-model="draft.rollCount" inputmode="numeric" :required="selected.cut"></label>
<label>متراژ هر طاقه (متر؛ اگر یکسان)<input v-model="draft.rollMeters" inputmode="decimal"></label>
<label>طول جداگانهٔ طاقه‌ها در صورت متفاوت بودن (متر)<textarea v-model="draft.variableRollMeters" placeholder="مثلاً ۲۰۰، ۱۹۸، ۲۰۵"></textarea></label></div><p v-if="flags&&flags.rollTotal!==null">جمع متراژ طاقه‌ها: {{fmt(flags.rollTotal)}} متر (جدا از مصرف واقعی)</p></template>
<p v-else class="warn">فقط محصول واقعاً بسته‌بندی و تأییدشده را ثبت کنید. این تأیید هیچ مصرف یا تحویل ایستگاه را دوباره ثبت نمی‌کند.</p>
<p class="hint">اگر همین گزارش را در فرم گوگل وارد کرده‌اید، دوباره ثبت نکنید؛ شماره مرجع را در هر دو یکسان نگه دارید. تحویل بین ایستگاه‌ها، تولید نهایی محسوب نمی‌شود.</p><div v-if="flags?.flags.length" class="warn"><p v-for="w in flags.flags" :key="w">{{w}}</p><label><input type="checkbox" v-model="ack"> مغایرت را دیدم؛ اعداد واقعی بدون تغییر ذخیره شوند.</label></div>
<button :disabled="!reportable||busy||(flags?.flags.length&&!ack)">ثبت گزارش روزانه</button>
</template></form></section>
<section><h2>گزارش روز {{date}}</h2><p>{{team?'گزارش کارگاه‌های مجاز':'گزارش‌های ثبت‌شده توسط شما'}} · {{fmt(visible.length)}} ردیف · منبع: ثبت سایت</p><label>فیلتر ایستگاه<select v-model="viewStation"><option value="">همه ایستگاه‌های مجاز</option><option v-for="s in stations" :value="s.code" :key="s.code">{{s.name}}</option></select></label><p v-if="truncated" class="warn">بیش از ۵۰۰ ردیف وجود دارد؛ جمع‌ها فقط مربوط به ردیف‌های نمایش‌داده‌شده‌اند.</p>
<div class="scroll"><table><thead><tr><th>ایستگاه / مرجع</th><th>کالا / ماده</th><th>تحویل کار</th><th>تأیید نهایی</th><th>مصرف / ضایعات (متر)</th><th>قد / طاقه</th><th>بررسی</th></tr></thead><tbody><tr v-for="r in visible" :key="r.id"><td>{{stationName(r.station)}}<br><small>{{r.reportReference||'ثبت قدیمی، بدون مرجع مشترک'}}</small></td><td>{{r.productName}}<br><small>{{r.materialName||'ماده ثبت نشده'}}</small></td><td>{{fmt(r.deliveredCount)}} {{r.unit}}</td><td>{{fmt(r.approvedCount)}} {{r.unit}}</td><td>{{fmt(r.consumedMeters)}} / {{fmt(r.wasteMeters)}}</td><td>{{fmt(r.cutLengths)}} / {{fmt(r.rollCount)}}</td><td>{{fmt(r.rollTotal)}} متر <p v-for="w in r.flags" :key="w" class="warn">{{w}}</p></td></tr></tbody></table></div>
<div class="cards"><div><h3>عملکرد ایستگاه (غیرنهایی)</h3><p v-for="(r,i) in stageTotals" :key="i">کارگاه {{r.workshop}} · {{stationName(r.station)}} · {{r.productName}} · {{fmt(r.quantity)}} {{r.unit}}</p></div>
<div><h3>تولید نهایی (فقط تأیید بسته‌بندی)</h3><p v-if="!approvedTotals.length">تأیید ثبت نشده؛ تولید نهایی نامشخص است.</p><p v-for="(r,i) in approvedTotals" :key="i">کارگاه {{r.workshop}} · {{r.productName}} · {{fmt(r.quantity)}} {{r.unit}}</p></div>
<div><h3>مصرف مواد</h3><p v-for="(r,i) in materialTotals" :key="i">{{stationName(r.station)}} · {{r.materialName||'ماده نامشخص'}} · {{fmt(r.consumed)}} متر مصرف / {{fmt(r.waste)}} متر ضایعات <span v-if="r.missing">· {{fmt(r.missing)}} ردیف بدون مقدار</span></p></div></div>
<NuxtLink v-if="team" to="/dashboard/saba-production-review">گزارش رسید تولید و سناریوی برنامهٔ ماهانه</NuxtLink></section>
</template></main>
</template>
<style scoped>.daily{max-width:1050px;margin:auto;padding:1rem;color:#173844}.daily section{padding:clamp(1rem,3vw,1.5rem);background:#fff;border:1px solid #cadade;border-radius:16px;margin:1rem 0}.grid,.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.cards div{background:#eef6f5;padding:1rem;border-radius:10px}.grid label,.station{display:flex;flex-direction:column;gap:4px}.station{font-weight:bold;max-width:100%;border-block-end:2px solid #87c9c7;padding-bottom:1rem}.daily input,.daily select,.daily textarea,.daily button{font:inherit;padding:.7rem;min-width:0;border:1px solid #9fb7bd;border-radius:8px}.daily button{background:#087e83!important;color:white}.daily button:disabled{opacity:.5}.warn,.hint{background:#fff3dc;padding:8px;border-radius:6px}.hint{background:#eef6f5}.scroll{overflow:auto}table{border-collapse:collapse;min-width:650px;width:100%}td,th{padding:.6rem;text-align:right;border-bottom:1px solid #dde7e9}small{color:#596f78}</style>
