<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import SabaCommercialManagerInputs from './SabaCommercialManagerInputs.vue'
import {actualOnlyStageProducts} from '../shared/saba-production-period-summary.mjs'
const props=defineProps({month:{type:String,required:true},shop:{type:String,required:true},day:String,settingsMode:Boolean,actualRows:{type:Array,default:()=>[]},pendingRequest:{type:Object,default:null}})
const state=ref(null),busy=ref(false),error=ref(''),context=ref(null),review=ref(false),notice=ref(''),scope=ref('day')
const f=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(n)
const plan=computed(()=>state.value?.plan)
const days=computed(()=>plan.value?.periods?.days||[])
const table=computed(()=>scope.value==='month'?plan.value?.periods?.month||[]:scope.value.startsWith('decade')?plan.value?.periods?.decades?.[Number(scope.value.slice(-1))-1]?.rows||[]:days.value.find(d=>d.date===props.day)?.rows||[])
const q=()=>({month:props.month,workshop:String(props.shop)})
let serial=0
async function load(){const current=++serial;busy.value=true;error.value='';state.value=null;context.value=null;review.value=false
 try{const response=await $fetch('/api/admin/saba-commercial-plan',{query:q(),cache:'no-store',retry:0});if(current===serial&&response.month===props.month&&response.shop===String(props.shop))state.value=response}catch{if(current===serial)error.value='سفارش‌های تأییدشده دریافت نشد؛ نبود داده صفر نیست.'}finally{if(current===serial)busy.value=false}}
onMounted(load);watch(()=>[props.month,props.shop,props.pendingRequest?.id,props.pendingRequest?.revision,props.pendingRequest?.due],load)
function prepared(value){context.value=value;review.value=false;notice.value='مبنای تأییدشده آماده است؛ آزمون برنامه را اجرا کنید.'}
function invalidate(){context.value=null;review.value=false}
async function make(action){if(busy.value||!state.value||!context.value||action==='save'&&!review.value)return;busy.value=true;notice.value=''
 try{const next=await $fetch('/api/admin/saba-commercial-plan',{query:q(),method:'POST',body:{action,revision:state.value.revision,context:context.value,managerConfirmed:review.value},retry:0});if(next.month===props.month&&next.shop===String(props.shop)){state.value=next;notice.value=action==='save'?'نسخه جدید برنامه ذخیره شد.':'پیشنهاد برنامه محاسبه شد؛ هنوز ذخیره نشده است.'}}catch(e){notice.value=e.data?.statusMessage||'محاسبه یا ذخیره انجام نشد.'}finally{busy.value=false}}
const show=x=>x==null?'نامعلوم':x
const stageKey=r=>r.stage==='برش'?'cut':r.stage==='ست'?'set':r.stage==='محصول نیمه‌ساخته'?'intermediate':'finished'
function actualFor(r,scope,date=props.day){const from=scope==='day'?date:scope==='month'?props.month+'/01':props.month+'/'+String(1+10*(Number(scope.slice(-1))-1)).padStart(2,'0'), to=scope==='day'?date:scope==='month'?days.value.at(-1)?.date:days.value.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===Number(scope.slice(-1))).at(-1)?.date, asOf=state.value?.asOf;if(!from||!to||!asOf||from>asOf)return null;const amounts=days.value.filter(d=>d.date>=from&&d.date<=to&&d.date<=asOf).map(d=>actualOnlyStageProducts(props.actualRows,stageKey(r),d.date,d.date,asOf).find(x=>x.code===r.code&&x.unit===r.unit)?.quantity).filter(x=>x!=null);return amounts.length?amounts.reduce((a,b)=>a+b,0):null}
function sheets(){const p=plan.value,columns=['مرحله','کد کالا','نام کالا','واحد','تعداد برنامه','تولید ثبت‌شده (غیرتخصیصی)']
 const row=(r,scope,date)=>[r.stage,r.code,r.name,r.unit,r.quantity,show(actualFor(r,scope,date))]
 return [{name:'راهنما',rows:[['عنوان','اطلاعات'],['وضعیت',p.finishable?'پیشنهاد برنامه، نیازمند تأیید مدیر؛ ثبت واقعی جداگانه است.':'پیشنهاد ناقص / کسری دارد؛ برای وعده تحویل قابل استفاده نیست.'],['موجودی',p.stockSource||'نامعلوم'],['فرمول',p.bomSource||'نامعلوم'],['ظرفیت',p.capacitySource||'نامعلوم'],['کسری مواد یا فرمول',p.shortages?.length??'نامعلوم'],['کسری روز کاری',p.unallocated?.length??'نامعلوم'],['ردیف دیرکرد',p.late?.length??'نامعلوم']]},
 {name:'تقاضای قطعی',rows:[['کد کالا','نام کالا','واحد','تقاضای ماه'],...p.targets.map(r=>[r.code,r.name,r.unit,r.quantity])]},
 {name:'ماهانه',rows:[columns,...p.periods.month.map(r=>row(r,'month'))]},
 {name:'دهه ها',rows:[['دهه',...columns],...p.periods.decades.flatMap(d=>d.rows.map(r=>[d.decade,...row(r,'decade'+d.decade)]))]},
 {name:'روزانه',rows:[['تاریخ',...columns,'وضعیت'],...p.periods.days.flatMap(d=>d.rows.map(r=>[d.date,...row(r,'day',d.date),r.bufferQuantity?'ذخیره داخلی: '+r.bufferQuantity:'سفارش تأییدشده']))]}]}
async function excel(){if(!plan.value?.ready)return;const m=await import('../shared/saba-production-export.mjs'),url=URL.createObjectURL(new Blob([m.productionWorkbook(sheets())],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='production-plan-'+props.shop+'-'+props.month.replace('/','-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function pdf(){if(!plan.value?.ready)return;const win=window.open('','_blank');if(!win)return;try{const m=await import('../shared/saba-production-export.mjs');win.opener=null;win.document.write(m.printableProduction(sheets(),props.shop,props.month));win.document.close();win.focus();setTimeout(()=>win.print(),350)}catch{win.close()}}
</script>
<template>
 <details class="commercial" :open="settingsMode||undefined" dir="rtl">
  <summary>برنامه تولید از سفارش‌های تأییدشده</summary>
  <div class="top"><button type="button" class="secondary" :disabled="busy" @click="load">به‌روزرسانی سفارش‌ها</button><span v-if="state">نسخه {{f(state.revision)}} · {{state.asOf}}</span></div>
  <p v-if="busy">در حال بررسی…</p><p v-if="error" class="warn" role="alert">{{error}}</p>
  <template v-if="plan"><p v-if="state.planStatus==='stale'" class="warn">سفارش‌های تأییدشده یا تاریخ مبنا تغییر کرده‌اند؛ هدف قطعی تازه نمایش داده می‌شود. تخصیص آینده فقط پیشنهاد است و باید نسخه جدید را مدیر تأیید کند. برنامه گذشته محفوظ است.</p><p v-else-if="state.planStatus==='proposal'" class="warn">پیش‌نمایش تازه؛ هنوز جایگزین نسخه ذخیره نشده است.</p>
   <h4>تقاضای قطعی ماه (قبل از کسر موجودی آزاد)</h4>
   <p v-if="!plan.targets?.length">سفارش تأییدشده با موعد این ماه ثبت نشده است.</p>
   <div v-for="r in plan.targets" :key="r.code+'|'+r.unit" class="entry"><span>{{r.name}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div>
   <template v-if="plan.backlog?.length"><h4>اصل سفارش ماه‌های قبل (پیش از کسر تخصیص)</h4><div v-for="r in plan.backlog" :key="r.code+'|'+r.unit" class="entry"><span>{{r.name}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div></template>
   <p>درخواست‌های در انتظار بررسی روی هدف قطعی اثری ندارند. ظرفیت پیشنهادی روز و تقاضای واقعی یکی نیستند.</p>
   <p v-if="!plan.ready" class="warn">مقدار قابل تولید و سفارش جدید هنوز نامعلوم است؛ موجودی آزادِ انبارها، فرمول، ظرفیت مشترک و تخصیص گزارش واقعی باید برای همین روز تأیید شوند. مانده تجمیعی یا تاریخ نامشخص کاردکس به‌تنهایی موجودی آزاد نیست.</p>
   <template v-if="!plan.ready&&state.frozen?.length"><h4>برنامه ذخیره‌شده روزهای سپری‌شده</h4><div v-for="(r,i) in state.frozen" :key="i" class="entry"><span>{{r.date}} · {{r.name||r.code}} · {{r.stage}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div></template>
   <template v-if="plan.ready">
    <p :class="{warn:!plan.finishable}">{{plan.finishable?'پیشنهاد بر مبنای موجودی و ظرفیت تأییدشده؛ نیازمند تأیید مدیر.':'کسری یا تعهد دیرکرد وجود دارد؛ برنامه قابل وعده نیست.'}}</p>
    <div class="top"><label>بازه<select v-model="scope"><option value="day">روز انتخابی</option><option value="decade1">دهه اول</option><option value="decade2">دهه دوم</option><option value="decade3">دهه سوم</option><option value="month">ماهانه</option></select></label><button type="button" @click="excel">دانلود Excel</button><button type="button" @click="pdf">چاپ / ذخیره PDF</button></div>
    <p v-if="!table.length">در این بازه ردیف تولید تخصیص نیافته است.</p>
    <div v-for="(r,i) in table" :key="i" class="entry"><span>{{r.name}} · {{r.stage}}<small v-if="r.bufferQuantity">ذخیره داخلی {{f(r.bufferQuantity)}}</small></span><b>{{f(r.quantity)}} {{r.unit}}<small>واقعی ثبت‌شده {{f(actualFor(r,scope))}}</small></b></div>
    <h4>تعهد، موجودی آماده و مقدار باقیمانده</h4>
    <div v-for="r in plan.lineResults" :key="r.id" class="entry"><span>{{r.name||r.code}} · سفارش {{f(r.quantity)}}<small>موجودی آماده {{f(r.readyStock)}} · تخصیص واقعی {{f(r.fulfilled)}} · تعهد باقی‌مانده {{f(r.remaining)}} · لازم برای تولید {{f(r.openToProduce)}}</small></span><b>{{r.ok?'منابع بررسی شد':'نیازمند بررسی'}}</b></div>
    <p v-if="plan.shortages?.length||plan.unallocated?.length" class="warn">کسری منابع/ظرفیت: {{f(plan.shortages?.length+plan.unallocated?.length)}} ردیف</p>
   </template>
  </template>
  <div v-if="settingsMode&&state" class="config"><h4>به‌روزرسانی مبنای تأییدشده مدیر</h4><SabaCommercialManagerInputs :month="month" :shop="shop" :pending-request="pendingRequest" @prepared="prepared" @invalidate="invalidate"/><button type="button" :disabled="busy||!context" @click="make('preview')">آزمون برنامه</button><label><input type="checkbox" v-model="review">منابع و برنامه را بررسی کردم</label><button type="button" :disabled="busy||!context||!review||!plan?.finishable" @click="make('save')">ذخیره نسخه</button><p v-if="notice" role="status">{{notice}}</p></div>
 </details>
</template>
<style scoped>
.commercial{border:1px solid #d6e5e3;border-radius:16px;background:white;padding:14px;margin:12px 0;color:#173b43}.commercial summary{font-weight:700;color:#11635b;cursor:pointer}.top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.entry{display:flex;gap:12px;justify-content:space-between;padding:8px;border-bottom:1px solid #d6e5e3;flex-wrap:wrap}.entry small{display:block;color:#50696c}.warn{background:#fff3dc;color:#82500c;padding:8px;border-radius:8px}.config{border-top:1px solid #d6e5e3;margin-top:12px;padding-top:10px}.commercial h4{margin:12px 0 5px}
</style>
