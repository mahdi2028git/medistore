<script setup>
import SabaHistoricalOrderEvidence from './SabaHistoricalOrderEvidence.vue'
import {computed,ref,onMounted,watch} from 'vue'
import SabaCommercialManagerInputs from './SabaCommercialManagerInputs.vue'
import SabaDecisionEvidence from './SabaDecisionEvidence.vue'
import {actualOnlyStageProducts} from '../shared/saba-production-period-summary.mjs'
const props=defineProps({month:{type:String,required:true},shop:{type:String,required:true},day:String,settingsMode:Boolean,actualRows:{type:Array,default:()=>[]},pendingRequest:{type:Object,default:null}})
const headroom=ref({}),headroomBusy=ref(false),headroomNotice=ref('');let headroomEpoch=0
const state=ref(null),busy=ref(false),error=ref(''),context=ref(null),review=ref(false),notice=ref(''),scope=ref('day')
const f=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:6}).format(n)
const plan=computed(()=>state.value?.plan)
const storefront=computed(()=>state.value?.storefront)
const proposedTable=computed(()=>scope.value==='month'?storefront.value?.proposedPeriods?.month||[]:scope.value.startsWith('decade')?storefront.value?.proposedPeriods?.decades?.[Number(scope.value.slice(-1))-1]?.rows||[]:storefront.value?.proposedPeriods?.days?.find(d=>d.date===props.day)?.rows||[])
const days=computed(()=>plan.value?.periods?.days||[])
const table=computed(()=>scope.value==='month'?plan.value?.periods?.month||[]:scope.value.startsWith('decade')?plan.value?.periods?.decades?.[Number(scope.value.slice(-1))-1]?.rows||[]:days.value.find(d=>d.date===props.day)?.rows||[])
const q=()=>({month:props.month,workshop:String(props.shop)})
let serial=0
async function load(){const current=++serial;busy.value=true;error.value='';state.value=null;context.value=null;review.value=false;headroomEpoch++;headroom.value={};headroomNotice.value=''
 try{const response=await $fetch('/api/admin/saba-commercial-plan',{query:q(),cache:'no-store',retry:0});if(current===serial&&response.month===props.month&&response.shop===String(props.shop))state.value=response}catch{if(current===serial)error.value='سفارش‌های قطعی دریافت نشدند؛ مقدار نامعلوم است.'}finally{if(current===serial)busy.value=false}}
onMounted(load);watch(()=>[props.month,props.shop,props.pendingRequest?.id,props.pendingRequest?.revision,props.pendingRequest?.due],load)
function prepared(value){context.value=value;review.value=false;headroomEpoch++;headroom.value={};headroomNotice.value='';notice.value='مبنای تأییدشده آماده است؛ آزمون برنامه را اجرا کنید.'}
function invalidate(){context.value=null;review.value=false;headroomEpoch++;headroom.value={};headroomNotice.value=''}
async function make(action){if(busy.value||!state.value||!context.value||action==='save'&&!review.value)return;busy.value=true;notice.value=''
 try{const next=await $fetch('/api/admin/saba-commercial-plan',{query:q(),method:'POST',body:{action,revision:state.value.revision,context:context.value,managerConfirmed:review.value},retry:0});if(next.month===props.month&&next.shop===String(props.shop)){state.value={...state.value,...next};headroomEpoch++;headroom.value={};headroomNotice.value='';notice.value=action==='save'?'نسخه جدید برنامه ذخیره شد.':'پیشنهاد برنامه آماده است؛ هنوز ذخیره نشده.';if(action==='save')await load()}}catch(e){notice.value=e.data?.statusMessage||'محاسبه یا ذخیره انجام نشد.'}finally{busy.value=false}}
const headKey=p=>p.code+'|'+p.unit
const headroomAvailable=computed(()=>!!plan.value?.ready&&(!!context.value||state.value?.planStatus==='current'))
async function checkHeadroom(product=null){if(headroomBusy.value||!state.value||!headroomAvailable.value)return;const epoch=headroomEpoch,start=serial,revision=state.value.revision,products=product?[product]:(state.value.capacityProducts||[]).filter(p=>!headroom.value[headKey(p)]).slice(0,30);headroomBusy.value=true;headroomNotice.value=''
 try{for(const p of products){if(epoch!==headroomEpoch||start!==serial||state.value?.revision!==revision)break;try{const r=await $fetch('/api/admin/saba-commercial-plan',{query:q(),method:'POST',body:{action:'headroom',revision,code:p.code,unit:p.unit,...(context.value?{context:context.value}:{})},retry:0});if(epoch===headroomEpoch&&start===serial&&state.value?.revision===revision)headroom.value={...headroom.value,[headKey(p)]:r.promise}}catch{if(epoch===headroomEpoch&&start===serial)headroom.value={...headroom.value,[headKey(p)]:{unknown:true,remainingCapacity:null}}}}if(epoch===headroomEpoch)headroomNotice.value='برآوردها را با هم جمع نکنید. با تغییر سفارش یا موجودی، دوباره محاسبه کنید.'}finally{headroomBusy.value=false}}
const show=x=>x==null?'نامعلوم':x
const stageKey=r=>r.stage==='برش'?'cut':r.stage==='ست'?'set':r.stage==='محصول نیمه‌ساخته'?'intermediate':'finished'
function actualFor(r,scope,date=props.day){const from=scope==='day'?date:scope==='month'?props.month+'/01':props.month+'/'+String(1+10*(Number(scope.slice(-1))-1)).padStart(2,'0'), to=scope==='day'?date:scope==='month'?days.value.at(-1)?.date:days.value.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===Number(scope.slice(-1))).at(-1)?.date, asOf=state.value?.asOf;if(!from||!to||!asOf||from>asOf)return null;const amounts=days.value.filter(d=>d.date>=from&&d.date<=to&&d.date<=asOf).map(d=>actualOnlyStageProducts(props.actualRows,stageKey(r),d.date,d.date,asOf).find(x=>x.code===r.code&&x.unit===r.unit)?.quantity).filter(x=>x!=null);return amounts.length?amounts.reduce((a,b)=>a+b,0):null}
function sheets(){const p=plan.value,columns=['مرحله','کد کالا','نام کالا','واحد','تعداد برنامه','تولید ثبت‌شده (غیرتخصیصی)']
 const row=(r,scope,date)=>[r.stage,r.code,r.name,r.unit,r.quantity,show(actualFor(r,scope,date))]
 return [{name:'راهنما',rows:[['عنوان','اطلاعات'],['وضعیت',p.finishable?'برنامه پیشنهادی است؛ مدیر باید تأیید کند. تولید واقعی جدا ثبت می‌شود.':'برنامه کسری دارد؛ موعد تحویل قابل تأیید نیست.'],['موجودی',p.stockSource||'نامعلوم'],['فرمول',p.bomSource||'نامعلوم'],['ظرفیت',p.capacitySource||'نامعلوم'],['کسری مواد یا فرمول',p.shortages?.length??'نامعلوم'],['کسری روز کاری',p.unallocated?.length??'نامعلوم'],['ردیف دیرکرد',p.late?.length??'نامعلوم']]},
 {name:'تقاضای قطعی',rows:[['کد کالا','نام کالا','واحد','تقاضای ماه'],...p.targets.map(r=>[r.code,r.name,r.unit,r.quantity])]},
 {name:'ماهانه',rows:[columns,...p.periods.month.map(r=>row(r,'month'))]},
 {name:'دهه ها',rows:[['دهه',...columns],...p.periods.decades.flatMap(d=>d.rows.map(r=>[d.decade,...row(r,'decade'+d.decade)]))]},
 {name:'روزانه',rows:[['تاریخ',...columns,'وضعیت'],...p.periods.days.flatMap(d=>d.rows.map(r=>[d.date,...row(r,'day',d.date),r.bufferQuantity?'ذخیره داخلی: '+r.bufferQuantity:'سفارش تأییدشده']))]},
 {name:'نیاز منابع',rows:[['نوع','مرحله','انبار','کد','نام','واحد','نیاز کل','از مانده آزاد','نیاز ساخت یا تأمین'],...[['سفارش',p.decision],['ذخیره',p.bufferDecision]].flatMap(([kind,e])=>[...(e?.materials||[]),...(e?.stages||[])].map(r=>[kind,r.stage,r.warehouse,r.code,r.name,r.unit,r.gross,show(r.stockUsed),show(r.net)]))]},
 {name:'نیروی لازم',rows:[['نوع','مرحله','ایستگاه','روز ایستگاه','برآورد نفر در پرتراکم‌ترین روز'],...[['سفارش',p.decision],['ذخیره',p.bufferDecision]].flatMap(([kind,e])=>(e?.resources||[]).map(r=>[kind,r.stage,r.resource,r.resourceDays,show(r.crewRequired)]))]},
 {name:'ظرفیت مستقل پایان ماه',rows:[['کد','نام','واحد','حداکثر افزایشی مستقل؛ قابل جمع نیست'],...(state.value?.capacityProducts||[]).map(r=>[r.code,r.name,r.unit,show(headroom.value[headKey(r)]?.remainingCapacity)])]}]}
async function excel(){if(!plan.value?.ready)return;const m=await import('../shared/saba-production-export.mjs'),url=URL.createObjectURL(new Blob([m.productionWorkbook(sheets())],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='production-plan-'+props.shop+'-'+props.month.replace('/','-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function pdf(){if(!plan.value?.ready)return;const win=window.open('','_blank');if(!win)return;try{const m=await import('../shared/saba-production-export.mjs');win.opener=null;win.document.write(m.printableProduction(sheets(),props.shop,props.month));win.document.close();win.focus();setTimeout(()=>win.print(),350)}catch{win.close()}}
const canReadPlan=()=>!busy.value&&!headroomBusy.value&&!props.settingsMode&&!context.value&&!review.value
useVisibleLiveRefresh(async()=>{const start=serial,query=q();try{const next=await $fetch('/api/admin/saba-commercial-plan',{query,cache:'no-store',retry:0});if(start===serial&&canReadPlan()&&next.month===props.month&&next.shop===String(props.shop)){if(state.value?.revision!==next.revision||state.value?.asOf!==next.asOf){headroomEpoch++;headroom.value={};headroomNotice.value=''}state.value=next;error.value=''}return true}catch(e){if([401,403].includes(e?.statusCode??e?.response?.status)){state.value=null;error.value='دسترسی برنامه تغییر کرده است.'}return false}},{enabled:canReadPlan,interval:180000,scopes:['production-reports','production-plan']})
</script>
<template>
 <details class="commercial" open dir="rtl">
  <summary>برنامه تولید و اهداف سفارش‌ها</summary><SabaHistoricalOrderEvidence :shop="String(shop)" :month="month"/>
  <div class="top"><span v-if="state">نسخه {{f(state.revision)}} · {{state.asOf}}</span></div>
  <p v-if="busy">در حال بررسی…</p><p v-if="error" class="warn" role="alert">{{error}}</p>
  <template v-if="plan"><p v-if="state.planStatus==='stale'" class="warn">سفارش یا تاریخ مبنا تغییر کرده است. هدف جدید نمایش داده می‌شود؛ برنامه آینده به تأیید مدیر نیاز دارد. برنامه گذشته حفظ شده است.</p><p v-else-if="state.planStatus==='proposal'" class="warn">پیش‌نمایش جدید هنوز ذخیره نشده است.</p>
   <h4>تقاضای قطعی ماه (قبل از کسر موجودی آزاد)</h4>
   <p v-if="!plan.targets?.length">سفارش تأییدشده با موعد این ماه ثبت نشده است.</p>
   <div v-for="r in plan.targets" :key="r.code+'|'+r.unit" class="entry"><span>{{r.name}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div>
   <template v-if="plan.backlog?.length"><h4>اصل سفارش ماه‌های قبل (پیش از کسر تخصیص)</h4><div v-for="r in plan.backlog" :key="r.code+'|'+r.unit" class="entry"><span>{{r.name}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div></template>
   <h4>هدف پیشنهادی از درخواست‌های خرید سایت (ماه ثبت)</h4>
   <p v-if="!storefront?.known" class="warn">درخواست‌های خرید سایت در دسترس نیستند؛ هدف نامعلوم است.</p>
   <template v-else>
    <p v-if="storefront.unmatched" class="warn">{{f(storefront.unmatched)}} کالا باید تطبیق داده شود؛ هنوز در هدف نیامده است.</p>
    <p v-if="!storefront.targets.length">برای این ماه درخواست خریدِ مرتبط دیگری ثبت نشده است.</p>
    <div v-for="r in storefront.combined" :key="r.code+'|'+r.unit" class="entry"><span>{{r.name}} · {{r.code}}<small>قطعی {{f(r.confirmed)}} + درخواست خرید سایت {{f(r.storefront)}}</small></span><b>هدف بررسی نهایی {{f(r.quantity)}} {{r.unit}}</b></div>

    <p>درخواست خرید فقط در هدف پیشنهادی است؛ تا تأیید بازرگانی سفارش یا موعد قطعی نیست. موجودی از آن کسر نشده و با پیش‌بینی قبلی جمع نمی‌شود.</p>
    <template v-if="storefront.proposedPeriods"><label>بازهٔ پیشنهادی سفارش سایت<select v-model="scope"><option value="day">روز انتخابی</option><option value="decade1">دهه اول</option><option value="decade2">دهه دوم</option><option value="decade3">دهه سوم</option><option value="month">ماهانه</option></select></label><div v-for="(r,i) in proposedTable" :key="i" class="entry"><span>{{r.name}} · {{r.stage}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div><p v-if="!proposedTable.length">در این بازه تولید پیشنهادی تخصیص نیافته است.</p></template>
    <p v-else-if="storefront.targets.length" class="warn">تخصیص روزانه و زمان آماده‌سازی این درخواست‌ها نیازمند مبنای تأییدشده موجودی و ظرفیت است. <a :href="'/production/settings?workshop='+shop+'&month='+encodeURIComponent(month)">بررسی مبنای برنامه</a></p>
   </template>
    <template v-if="state?.programTargets?.some(r=>r.manual!==null)"><h4>هدف تولید تعیین‌شده</h4><p>هدف پایه + مازاد خالص سفارش‌های ویژه (پس از پوشش تأییدشده)، با حفظ کف نیاز سفارش‌های موجود؛ تخصیص مازاد نیازمند تأیید ظرفیت و موجودی است.</p><div v-for="r in state.programTargets.filter(x=>x.manual!==null)" :key="'manual-'+r.code+'|'+r.unit" class="entry"><span>{{r.name}}<small>هدف پایه {{r.base==null?'تعیین نشده':f(r.base)}} · مازاد ویژه {{f(r.specialNet??0)}} · پوشش نامشخص {{f(r.specialUnknown??0)}} · سفارش قطعی {{f(r.confirmed)}} · درخواست خرید سایت {{r.demandComplete?f(r.storefront):'نامعلوم یا ناقص'}}</small><small v-if="r.risk" class="warn">هدف مدیر کمتر از نیاز سفارش است.</small></span><b>هدف برنامه {{f(r.quantity)}} {{r.unit}}</b></div></template>
   <p v-if="!plan.ready" class="warn">ظرفیت سفارش جدید هنوز معلوم نیست. موجودی آزاد، فرمول، ظرفیت مشترک و تخصیص واقعی امروز را تأیید کنید. مانده کاردکس به‌تنهایی موجودی آزاد نیست.</p>
   <template v-if="!plan.ready&&state.frozen?.length"><h4>برنامه ذخیره‌شده روزهای سپری‌شده</h4><div v-for="(r,i) in state.frozen" :key="i" class="entry"><span>{{r.date}} · {{r.name||r.code}} · {{r.stage}}</span><b>{{f(r.quantity)}} {{r.unit}}</b></div></template>
   <template v-if="plan.ready">
    <p :class="{warn:!plan.finishable}">{{plan.finishable?'پیشنهاد بر اساس موجودی و ظرفیت تأییدشده؛ منتظر تأیید مدیر.':'کسری یا تأخیر داریم؛ تحویل قابل وعده نیست.'}}</p>
    <div class="top"><label>بازه<select v-model="scope"><option value="day">روز انتخابی</option><option value="decade1">دهه اول</option><option value="decade2">دهه دوم</option><option value="decade3">دهه سوم</option><option value="month">ماهانه</option></select></label><button type="button" @click="excel">دانلود Excel</button><button type="button" @click="pdf">چاپ / ذخیره PDF</button></div>
    <p v-if="!table.length">در این بازه ردیف تولید تخصیص نیافته است.</p>
    <div v-for="(r,i) in table" :key="i" class="entry"><span>{{r.name}} · {{r.stage}}<small v-if="r.bufferQuantity">ذخیره داخلی {{f(r.bufferQuantity)}}</small></span><b>{{f(r.quantity)}} {{r.unit}}<small>واقعی ثبت‌شده {{f(actualFor(r,scope))}}</small></b></div>
    <SabaDecisionEvidence :evidence="plan.decision" title="منابع لازم برای تعهدهای قطعی (فقط کارهای آینده)" />
    <SabaDecisionEvidence v-if="plan.reserves?.length" :evidence="plan.bufferDecision" title="منابع جداگانه ذخیره برش ماه آینده" />
    <h4>حداکثر سفارش افزایشی مستقل هر محصول تا پایان ماه</h4>
    <p>این ظرفیت‌ها جداگانه و با منابع مشترک محاسبه شده‌اند. جمع نکنید؛ برای پذیرش چند کالا، سبد را یکجا بررسی کنید.</p>
    <p v-if="!state.capacityProducts?.length" class="warn">اطلاعات این محصول کامل نیست. آن را در تنظیم برنامه اضافه کنید.</p>
    <button v-else type="button" class="secondary" :disabled="headroomBusy||busy||!headroomAvailable" @click="checkHeadroom()">{{headroomBusy?'در حال بررسی…':'محاسبه / ادامه همه ظرفیت‌های مستقل'}}</button>
    <div v-for="r in state.capacityProducts||[]" :key="headKey(r)" class="entry"><span>{{r.name}} · {{r.code}}</span><b>{{f(headroom[headKey(r)]?.remainingCapacity)}} {{r.unit}}<small v-if="headroom[headKey(r)]?.capacityBounded">سقف محاسباتی</small></b><button type="button" class="secondary" :disabled="headroomBusy||busy||!headroomAvailable" @click="checkHeadroom(r)">سنجش جداگانه</button></div><p v-if="!headroomAvailable" class="warn">برای محاسبه ظرفیت، پیش‌نمایش جدید را بررسی کنید.</p><p v-if="headroomNotice" role="status">{{headroomNotice}}</p>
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
