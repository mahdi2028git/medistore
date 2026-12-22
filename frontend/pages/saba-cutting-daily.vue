<script setup>
import {cutCheck,validateStationRow,units,componentNames,stationProductAllowed} from '../shared/saba-cutting.mjs'
import {digits,tehranToday,solar,isSabaHoliday} from '../shared/saba-survey.mjs'
definePageMeta({path:'/dashboard/saba-daily-report',alias:['/dashboard/saba-cutting-daily']})
useHead({title:'ثبت گزارش روزانه صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const path='/api/planning/saba-cutting',date=ref(tehranToday()),catalog=ref([]),rows=ref([]),stations=ref([]),team=ref(false),canApprove=ref(false),canEdit=ref(false),editing=ref(null),history=ref(null),ready=ref(false),busy=ref(false),message=ref(''),productSearch=ref(''),materialSearch=ref(''),ack=ref(false),viewStation=ref('')
const blank=()=>({workshop:'',station:'',recordType:'handoff',linkedReference:'',productCode:'',materialCode:'',unit:'',deliveredCount:'',approvedCount:'',consumedMeters:'',wasteMeters:'',cutLengths:'',rollCount:'',rollMeters:'',variableRollMeters:'',packCount:'',unitsPerPack:'',looseConfirmedUnits:'',completeSets:'',components:[]})
const draft=ref(blank()),pending=ref(null),truncated=ref(false)
const workshops=computed(()=>[...new Set(stations.value.map(s=>s.workshop))].sort())
const availableStations=computed(()=>stations.value.filter(s=>s.workshop===draft.value.workshop))
const selected=computed(()=>availableStations.value.find(s=>s.code===draft.value.station))
const isApproval=computed(()=>draft.value.recordType==='packing-approval')
const isPacking=computed(()=>isApproval.value||draft.value.recordType==='packing-report')
const currentProduct=computed(()=>catalog.value.find(g=>g.code===draft.value.productCode))
const kind=computed(()=>currentProduct.value?.kind||'unknown')
const isSet=computed(()=>['gown-set','sheet-set'].includes(kind.value))
function applyPackingMode(){if(isPacking.value){draft.value.unit=isSet.value?'ست':'عدد'}}
watch(()=>draft.value.productCode,()=>{draft.value.components=componentNames(kind.value).map(name=>({name,perSet:'',good:''}));draft.value.completeSets='';applyPackingMode()})
watch(isPacking,applyPackingMode)
const norm=v=>digits(v).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
const products=computed(()=>catalog.value.filter(g=>stationProductAllowed(selected.value,g.code,g.group,isPacking.value)&&(norm(g.name+' '+g.code).includes(norm(productSearch.value))||g.code===draft.value.productCode)))
const materials=computed(()=>catalog.value.filter(g=>norm(g.name+' '+g.code).includes(norm(materialSearch.value))||g.code===draft.value.materialCode))
const fmt=n=>n==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n)
const number=v=>{const s=digits(v).trim().replace(/٫/g,'.');return /^\d+(\.\d{1,3})?$/.test(s)?Number(s):null}
const form=computed(()=>{const d=draft.value,parts=d.variableRollMeters.trim().split(/[،,;؛\n]+/).map(s=>s.trim()).filter(Boolean),packing=isPacking.value;return {workshop:selected.value?.workshop,station:d.station,recordType:d.recordType,reportReference:d.linkedReference||'00000000-0000-4000-8000-000000000000',date:solar(date.value),productCode:d.productCode,productGroup:currentProduct.value?.group||'',materialCode:packing?'':d.materialCode,unit:d.unit,deliveredCount:packing?null:number(d.deliveredCount),approvedCount:null,consumedMeters:packing?null:number(d.consumedMeters),wasteMeters:packing?null:number(d.wasteMeters),cutLengths:packing?null:number(d.cutLengths),rollCount:packing?null:number(d.rollCount),rollMeters:packing||parts.length?null:number(d.rollMeters),variableRollMeters:packing?[]:parts.map(number),packCount:packing?number(d.packCount):null,unitsPerPack:packing?number(d.unitsPerPack):null,looseConfirmedUnits:packing?number(d.looseConfirmedUnits):null,completeSets:packing&&isSet.value?number(d.completeSets):null,components:packing&&isSet.value?d.components.map(c=>({name:c.name,perSet:number(c.perSet),good:number(c.good)})):[]}})
const parsed=computed(()=>validateStationRow({...form.value,id:'00000000-0000-4000-8000-000000000000'},tehranToday(),{allowed:workshops.value,approve:canApprove.value}))
const reportable=computed(()=>!!parsed.value&&(isPacking.value?(kind.value!=='unknown'&&['packCount','unitsPerPack','looseConfirmedUnits','completeSets'].every(k=>!draft.value[k].trim()||number(draft.value[k])!==null)&&draft.value.components.every(c=>['perSet','good'].every(k=>!c[k].trim()||number(c[k])!==null))):(['consumedMeters','wasteMeters','cutLengths','rollCount','rollMeters'].every(k=>!draft.value[k].trim()||number(draft.value[k])!==null)&&(!draft.value.variableRollMeters.trim()||!draft.value.rollMeters.trim()))))

const today=computed(()=>tehranToday()),holiday=computed(()=>isSabaHoliday(date.value)),holidayWork=ref(false)
watch(date,()=>{holidayWork.value=false})
const linkedApproved=r=>r.recordType==='packing-report'&&rows.value.some(a=>a.recordType==='packing-approval'&&a.reportReference===r.reportReference&&a.station===r.station)
const canCorrect=r=>canEdit.value&&r.recordType!=='packing-approval'&&!linkedApproved(r)
function beginEdit(r){
 if(!canCorrect(r))return
 editing.value={id:r.id,ownerId:r.ownerId,revision:r.revision}
 date.value=r.date
 nextTick(()=>{holidayWork.value=!!r.actualHolidayWork||isSabaHoliday(r.date)})
 draft.value={...blank(),workshop:r.workshop,station:r.station,recordType:r.recordType,productCode:r.productCode,materialCode:r.materialCode||'',deliveredCount:String(r.deliveredCount??''),consumedMeters:String(r.consumedMeters??''),wasteMeters:String(r.wasteMeters??''),cutLengths:String(r.cutLengths??''),rollCount:String(r.rollCount??''),rollMeters:String(r.rollMeters??''),variableRollMeters:(r.variableRollMeters||[]).join('، ')}
 nextTick(()=>{draft.value.unit=units.includes(r.unit)?r.unit:'';draft.value.packCount=String(r.packCount??'');draft.value.unitsPerPack=String(r.unitsPerPack??'');draft.value.looseConfirmedUnits=String(r.looseConfirmedUnits??'');draft.value.completeSets=String(r.completeSets??'');draft.value.components=(r.components||[]).map(c=>({name:c.name,perSet:String(c.perSet??''),good:String(c.good??'')}))})
}
function cancelEdit(){editing.value=null;draft.value=blank();productSearch.value='';materialSearch.value='';load()}
async function showHistory(r){
 if(!canEdit.value||busy.value)return
 try{const x=await $fetch(path,{query:{history:'1',ownerId:r.ownerId,id:r.id},cache:'no-store',retry:0});history.value=x.history;message.value='سوابق اصلاح دریافت شد.'}catch{message.value='دریافت سوابق انجام نشد.'}
}
const flags=computed(()=>reportable.value?cutCheck(parsed.value):null)
watch(()=>JSON.stringify(form.value),()=>{ack.value=false})
function setWorkshop(){draft.value.station='';draft.value.recordType='handoff';draft.value.linkedReference=''}
function setStation(){draft.value.recordType=selected.value?.rollOnly?'':selected.value?.packing?'packing-report':'handoff';draft.value.linkedReference=''}
const pendingPacking=computed(()=>rows.value.filter(r=>r.recordType==='packing-report'&&r.station===draft.value.station&&r.workshop===draft.value.workshop&&r.reportReference&&!rows.value.some(a=>a.recordType==='packing-approval'&&a.station===r.station&&a.reportReference===r.reportReference)))
function linkPacking(id){const r=pendingPacking.value.find(x=>x.id===id);if(!r){draft.value.linkedReference='';return}draft.value.productCode=r.productCode;draft.value.linkedReference=r.reportReference;nextTick(()=>{draft.value.unit=r.unit;draft.value.packCount=String(r.packCount??'');draft.value.unitsPerPack=String(r.unitsPerPack??'');draft.value.looseConfirmedUnits=String(r.looseConfirmedUnits??'');draft.value.completeSets=String(r.completeSets??'');draft.value.components=(r.components||[]).map(c=>({name:c.name,perSet:String(c.perSet??''),good:String(c.good??'')}))})}
watch(()=>draft.value.recordType,v=>{if(v!=='packing-approval')draft.value.linkedReference=''})
const visible=computed(()=>rows.value.filter(r=>!viewStation.value||r.station===viewStation.value))
const stationName=code=>stations.value.find(s=>s.code===code)?.name||('انبار '+code)
const stageTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='handoff')){const key=JSON.stringify([r.workshop,r.station,r.productCode,r.unit]),p=sums.get(key)||{workshop:r.workshop,station:r.station,productName:r.productName,unit:r.unit,quantity:0};p.quantity+=r.deliveredCount;sums.set(key,p)}return [...sums.values()]})
const approvedTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='packing-approval')){const key=JSON.stringify([r.workshop,r.productCode,r.unit]),p=sums.get(key)||{workshop:r.workshop,productName:r.productName,unit:r.unit,quantity:0};p.quantity+=r.approvedCount;sums.set(key,p)}return [...sums.values()]})
const materialTotals=computed(()=>{const sums=new Map();for(const r of visible.value.filter(r=>r.recordType==='handoff')){const key=JSON.stringify([r.workshop,r.station,r.materialCode||null]),p=sums.get(key)||{workshop:r.workshop,station:r.station,materialName:r.materialName,consumed:0,waste:0,missing:0};if(r.consumedMeters!==null)p.consumed+=r.consumedMeters;if(r.wasteMeters!==null)p.waste+=r.wasteMeters;if(r.consumedMeters===null||r.wasteMeters===null)p.missing++;sums.set(key,p)}return [...sums.values()]})
async function load(){
 if(busy.value)return;if(!solar(date.value)){message.value='تاریخ شمسی معتبر نیست.';return}
 busy.value=true;message.value=''
 try{const x=await $fetch(path,{query:{date:solar(date.value)},cache:'no-store',retry:0});date.value=x.date;catalog.value=x.catalog;rows.value=x.rows;stations.value=x.stations;team.value=x.team;canApprove.value=x.canApprove;canEdit.value=x.canEdit;truncated.value=x.truncated;ready.value=true}catch{rows.value=[];catalog.value=[];stations.value=[];ready.value=false;message.value='ورود عضو فعال کارگاه یا مدیر برنامه‌ریزی صبا لازم است.'}finally{busy.value=false}
}
onMounted(load)
async function submit(){
 if(!reportable.value||busy.value||(holiday.value&&!holidayWork.value)||(!editing.value&&date.value!==tehranToday())||(flags.value.flags.length&&!ack.value))return
 const row={...form.value,actualHolidayWork:holiday.value&&holidayWork.value},key=JSON.stringify(row)
 if(pending.value?.key!==key)pending.value={key,id:crypto.randomUUID()}
 busy.value=true;message.value=''
 try{await $fetch(path,editing.value?{method:'PATCH',body:{...row,...editing.value},retry:0}:{method:'POST',body:{...row,id:pending.value.id,reportReference:draft.value.linkedReference||pending.value.id},retry:0});editing.value=null;draft.value={...blank(),workshop:draft.value.workshop};productSearch.value='';materialSearch.value='';pending.value=null;message.value='ردیف ثبت شد.'}catch(e){message.value=e.data?.message||'ثبت انجام نشد؛ دوباره تلاش کنید.';return}finally{busy.value=false}
 await load();if(ready.value)message.value='ردیف ثبت شد.'
}
</script>
<template>
<main class="daily" dir="rtl">
<header><NuxtLink to="/dashboard/planning">میز کار صبا</NuxtLink><h1>ثبت گزارش روزانه</h1><p>هر انبار، یک ایستگاه کاری (ایستگاه‌های مستقل جدا) · گزارش ساده و جداگانهٔ کارگاه‌ها</p></header>
<p role="status">{{message}}</p>
<label>تاریخ شمسی<input v-model="date" :readonly="!canEdit" placeholder="۱۴۰۵/۱۰/۰۱" @change="!editing&&load()"></label><button @click="load" :disabled="busy">دریافت گزارش روز</button>
<template v-if="ready">
<p v-if="holiday" class="hint">تعطیل هفتگی (پنجشنبه یا جمعه) · روز کاری برنامه‌ریزی‌شده نیست؛ نبود گزارش به معنای تولید صفر نیست.</p>
<p v-else class="hint">روز کاری · نبود گزارش به معنای تولید صفر نیست.</p>
<section v-if="date===today||editing"><h2>{{editing?'اصلاح گزارش (پنل مدیر)':'افزودن گزارش امروز'}}</h2><p v-if="editing" class="hint">اصلاح با ثبت تاریخ و مقادیر قبلی در سوابق مدیر ذخیره می‌شود. تأیید نهایی و موارد تأییدشده قفل هستند.</p><form @submit.prevent="submit"><label v-if="holiday"><input type="checkbox" v-model="holidayWork"> کار استثنایی واقعاً انجام شده است؛ گزارش واقعی ثبت شود.</label>
<label class="station">۱. انتخاب کارگاه
<select v-model="draft.workshop" @change="!editing&&setWorkshop()" required><option value="">ابتدا کارگاه را انتخاب کنید</option><option v-for="w in workshops" :key="w" :value="w">کارگاه {{w}}</option></select></label>
<template v-if="draft.workshop"><div class="product-row">
<h3>۲. ردیف محصول</h3><p class="hint">برای هر محصول، ایستگاه کاری خودش را انتخاب کنید. بعد از ثبت ردیف، می‌توانید ردیف بعدی با ایستگاه دیگرِ همین کارگاه اضافه کنید.</p>
<label class="station">ایستگاه کاری این ردیف محصول
<select v-model="draft.station" @change="!editing&&setStation()" required><option value="">انبار محل کار این محصول را انتخاب کنید</option><option v-for="s in availableStations" :key="s.code" :value="s.code">{{s.warehouseCode||s.code}} · {{s.name}}</option></select></label>
<template v-if="selected">
<p>مشخصات کالا و مقدار گزارش</p>
<div class="grid">
<label>نوع گزارش<select v-model="draft.recordType" :disabled="!!editing" required><option v-if="selected.rollOnly" value="">مرحله برش یا بسته‌بندی رول را انتخاب کنید</option><option value="handoff">{{selected.cut?'برش / نیمه‌ساخته تحویل‌شده':'مقدار کار تحویل‌شده در ایستگاه'}}</option><option v-if="selected.packing" value="packing-report">بسته‌بندی انجام‌شده (در انتظار تأیید)</option><option v-if="selected.packing&&canApprove" value="packing-approval">تأیید نهایی بسته‌بندی</option></select></label>
<p v-if="selected.rollOnly" class="hint">برش رول نیمه‌ساخته است. برای بسته‌بندی فقط دو کالای رول ملحفه و تأیید مسئول مجاز معتبرند. مقدار نهایی بر حسب واحد سپیدار (عدد) است؛ عبارت ۱۰ عددی در نام کالا دوباره ضرب نمی‌شود.</p><label v-if="isApproval&&pendingPacking.length">تأیید بسته‌بندی گزارش‌شده (اختیاری)<select @change="linkPacking($event.target.value)"><option value="">تأیید مستقل بر اساس شمارش واقعی</option><option v-for="r in pendingPacking" :key="r.id" :value="r.id">{{r.productName}} · {{fmt(r.packedQuantity)}} {{r.unit}}</option></select></label><label>جستجوی نام یا کد کالا<input v-model="productSearch" placeholder="مثلاً شلوار یا گان"></label><label>کالا<select v-model="draft.productCode" required><option value="">انتخاب کالا</option><option v-for="g in products" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>واحد<select v-model="draft.unit" :disabled="isPacking&&(isSet||selected.rollOnly)" required><option value="">واحد را تعیین کنید</option><option v-for="u in units" :key="u">{{u}}</option></select></label>
<label v-if="!isPacking">{{selected.cut?'تعداد نیمه‌ساخته برش‌خورده و تحویل‌شده':'تعداد کار تحویل‌شده در ایستگاه'}}<input v-model="draft.deliveredCount" inputmode="numeric" required></label></div>
<template v-if="!isPacking"><p>۴. مصرف واقعی مواد و جزئیات طاقه (متر)</p>
<div class="grid"><label>جستجوی مادهٔ مصرفی (اختیاری)<input v-model="materialSearch" placeholder="مثلاً اسپان"></label><label>ماده مصرفی (اختیاری)<select v-model="draft.materialCode"><option value="">ثبت نشده</option><option v-for="g in materials" :key="g.code" :value="g.code">{{g.name}} · {{g.code}}</option></select></label>
<label>متراژ مصرف واقعی (متر)<input v-model="draft.consumedMeters" inputmode="decimal" :required="selected.cut"></label>
<label>ضایعات (متر)<input v-model="draft.wasteMeters" inputmode="decimal" :required="selected.cut"></label>
<label>تعداد قد<input v-model="draft.cutLengths" inputmode="numeric" :required="selected.cut"></label><label>تعداد طاقه<input v-model="draft.rollCount" inputmode="numeric" :required="selected.cut"></label>
<label>متراژ هر طاقه (متر؛ اگر یکسان)<input v-model="draft.rollMeters" inputmode="decimal"></label>
<label>طول جداگانهٔ طاقه‌ها در صورت متفاوت بودن (متر)<textarea v-model="draft.variableRollMeters" placeholder="مثلاً ۲۰۰، ۱۹۸، ۲۰۵"></textarea></label></div><p v-if="flags&&flags.rollTotal!==null">جمع متراژ طاقه‌ها: {{fmt(flags.rollTotal)}} متر (جدا از مصرف واقعی)</p></template>
<template v-else>
<p v-if="kind==='unknown'" class="warn">نوع کالا هنوز مشخص نیست. کد و گروه کالای ست باید از فهرست سپیدار تأیید شود.</p>
<div v-else>
<h3>{{isSet?'تکمیل ست و بسته‌بندی':'بسته‌بندی محصول'}}</h3>
<template v-if="isSet"><label>تعداد ست واقعاً کامل‌شده<input v-model="draft.completeSets" inputmode="numeric" required></label><p class="hint">ثبت شمارش اجزا اختیاری است. برای جزء غیرضروری نیاز هر ست را صفر بزنید؛ عدد ناموجود را حدس نزنید.</p>
<div class="grid" v-for="c in draft.components" :key="c.name"><label>{{c.name}} · نیاز هر ست<input v-model="c.perSet" inputmode="numeric"></label><label>{{c.name}} · تعداد سالم شمارش‌شده<input v-model="c.good" inputmode="numeric"></label></div></template>
<div class="grid"><label>تعداد بسته کامل واقعی<input v-model="draft.packCount" inputmode="numeric" required></label>
<label>{{isSet?'تعداد ست در هر بسته':'تعداد واحد سپیدار در هر بسته'}}<input v-model="draft.unitsPerPack" inputmode="numeric"></label>
<label>{{isApproval?'واحد سالم خارج از بسته (فقط اگر جداگانه تأیید شده)':'واحد سالم خارج از بسته (اختیاری و جداگانه)'}}<input v-model="draft.looseConfirmedUnits" inputmode="numeric"></label></div>
<p v-if="parsed"><b>{{isApproval?'تعداد نهایی برای تأیید':'تعداد واقعی بسته‌بندی گزارش‌شده'}}: {{fmt(parsed.packedQuantity)}} {{draft.unit}}</b> (تعداد بسته × اندازهٔ بسته + مقدار خارج از بسته؛ خود بسته به تعداد محصول اضافه نمی‌شود)</p>
<p v-if="isApproval&&!parsed" class="warn">تعداد بسته و مقدار هر بسته یا ست کامل را بررسی کنید. در صورت مغایرت، تأیید نهایی ممکن نیست.</p>
<p class="hint">{{isApproval?'فقط محصول واقعاً بسته‌بندی و تأییدشده را ثبت کنید.':'این گزارش تا تأیید مسئول مجاز تولید نهایی محسوب نمی‌شود.'}}</p></div>
</template>
<p class="hint">اگر همین گزارش را در فرم گوگل وارد کرده‌اید، دوباره ثبت نکنید؛ گزارش‌های مشابه همان روز باید توسط مدیر تطبیق داده شوند. تحویل بین ایستگاه‌ها، تولید نهایی محسوب نمی‌شود.</p><div v-if="flags?.flags.length" class="warn"><p v-for="w in flags.flags" :key="w">{{w}}</p><label><input type="checkbox" v-model="ack"> مغایرت را دیدم؛ اعداد واقعی بدون تغییر ذخیره شوند.</label></div>
<button :disabled="!reportable||busy||(holiday&&!holidayWork)||(flags?.flags.length&&!ack)">{{editing?'ذخیره اصلاح':'افزودن ردیف محصول به گزارش امروز'}}</button><button v-if="editing" type="button" @click="cancelEdit">لغو اصلاح</button>
</template></div></template></form></section>
<section><h2>گزارش روز {{date}}</h2><p>{{team?'گزارش کارگاه‌های مجاز':'گزارش‌های ثبت‌شده توسط شما'}} · {{fmt(visible.length)}} ردیف · منبع: ثبت سایت</p><label>فیلتر ایستگاه<select v-model="viewStation"><option value="">همه ایستگاه‌های مجاز</option><option v-for="s in stations" :value="s.code" :key="s.code">{{s.name}}</option></select></label><p v-if="truncated" class="warn">بیش از ۵۰۰ ردیف وجود دارد؛ جمع‌ها فقط مربوط به ردیف‌های نمایش‌داده‌شده‌اند.</p>
<div class="scroll"><table><thead><tr><th>ایستگاه</th><th>کالا / ماده</th><th>تحویل کار</th><th>بسته‌بندی گزارش‌شده / تأیید نهایی</th><th>مصرف / ضایعات (متر)</th><th>قد / طاقه</th><th>بررسی</th><th v-if="canEdit">اصلاح</th></tr></thead><tbody><tr v-for="r in visible" :key="r.id"><td>{{stationName(r.station)}}<small v-if="r.actualHolidayWork"> · کار استثنایی</small></td><td>{{r.productName}}<br><small>{{r.materialName||'ماده ثبت نشده'}}</small></td><td>{{fmt(r.deliveredCount)}} {{r.unit}}</td><td>{{fmt(r.packedQuantity??null)}} / {{fmt(r.approvedCount)}} {{r.unit}}</td><td>{{fmt(r.consumedMeters)}} / {{fmt(r.wasteMeters)}}</td><td>{{fmt(r.cutLengths)}} / {{fmt(r.rollCount)}}</td><td>{{fmt(r.rollTotal)}} متر <p v-for="w in r.flags" :key="w" class="warn">{{w}}</p></td><td v-if="canEdit"><button v-if="canCorrect(r)" @click="beginEdit(r)">ویرایش</button><small v-else>قفل تأیید</small><button @click="showHistory(r)">سوابق</button></td></tr></tbody></table></div>
<section v-if="history"><h3>سوابق اصلاح</h3><p v-if="!history.length">اصلاحی ثبت نشده است.</p><div v-for="h in history" :key="h.revision"><b>نسخه {{h.revision}} · {{h.editedAt}} · شناسه مدیر {{h.editorId}}</b><p>قبل: {{h.previous.date}}، {{h.previous.productName}}، {{h.previous.station}}، مقدار {{fmt(h.previous.deliveredCount??h.previous.packedQuantity)}}، مصرف {{fmt(h.previous.consumedMeters)}}، ضایعات {{fmt(h.previous.wasteMeters)}}</p><p>بعد: {{h.current.date}}، {{h.current.productName}}، {{h.current.station}}، مقدار {{fmt(h.current.deliveredCount??h.current.packedQuantity)}}، مصرف {{fmt(h.current.consumedMeters)}}، ضایعات {{fmt(h.current.wasteMeters)}}</p></div><button @click="history=null">بستن سوابق</button></section><div class="cards"><div><h3>عملکرد ایستگاه (غیرنهایی)</h3><p v-for="(r,i) in stageTotals" :key="i">کارگاه {{r.workshop}} · {{stationName(r.station)}} · {{r.productName}} · {{fmt(r.quantity)}} {{r.unit}}</p></div>
<div><h3>تولید نهایی (فقط تأیید بسته‌بندی)</h3><p v-if="!approvedTotals.length">تأیید ثبت نشده؛ تولید نهایی نامشخص است.</p><p v-for="(r,i) in approvedTotals" :key="i">کارگاه {{r.workshop}} · {{r.productName}} · {{fmt(r.quantity)}} {{r.unit}}</p></div>
<div><h3>مصرف مواد</h3><p v-for="(r,i) in materialTotals" :key="i">{{stationName(r.station)}} · {{r.materialName||'ماده نامشخص'}} · {{fmt(r.consumed)}} متر مصرف / {{fmt(r.waste)}} متر ضایعات <span v-if="r.missing">· {{fmt(r.missing)}} ردیف بدون مقدار</span></p></div></div>
<NuxtLink v-if="team" to="/dashboard/saba-production-review">گزارش رسید تولید و سناریوی برنامهٔ ماهانه</NuxtLink></section>
</template></main>
</template>
<style scoped>.daily{max-width:1050px;margin:auto;padding:1rem;color:#173844}.daily section{padding:clamp(1rem,3vw,1.5rem);background:#fff;border:1px solid #cadade;border-radius:16px;margin:1rem 0}.grid,.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.cards div{background:#eef6f5;padding:1rem;border-radius:10px}.grid label,.station{display:flex;flex-direction:column;gap:4px}.product-row{margin-top:1rem;padding:1rem;border:1px solid #d4e2e1;border-radius:12px;background:#fbfefe}.station{font-weight:bold;max-width:100%;border-block-end:2px solid #87c9c7;padding-bottom:1rem}.daily input,.daily select,.daily textarea,.daily button{font:inherit;padding:.7rem;min-width:0;border:1px solid #9fb7bd;border-radius:8px}.daily button{background:#087e83!important;color:white}.daily button:disabled{opacity:.5}.warn,.hint{background:#fff3dc;padding:8px;border-radius:6px}.hint{background:#eef6f5}.scroll{overflow:auto}table{border-collapse:collapse;min-width:650px;width:100%}td,th{padding:.6rem;text-align:right;border-bottom:1px solid #dde7e9}small{color:#596f78}</style>
