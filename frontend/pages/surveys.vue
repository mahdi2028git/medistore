<script setup>
definePageMeta({layout:'production',path:'/production/reports',alias:['/surveys'],key:route=>route.fullPath})
import {computed,ref} from 'vue'
import {groupWorkshopReports} from '../shared/saba-report-day-groups.mjs'
const route=useRoute(),endpoint='/api/planning/saba-report-history'
const q={month:typeof route.query.month==='string'?route.query.month:'all',...(route.query.workshop===undefined?{}:{workshop:route.query.workshop})}
const initial=await useRequestFetch()(endpoint,{query:q,cache:'no-store',retry:0}).catch(e=>{throw createError({statusCode:e.statusCode??503,statusMessage:'دریافت گزارش‌ها ممکن نیست'})})
const data=ref(initial),month=ref(initial.month),shop=ref(typeof q.workshop==='string'?q.workshop:''),loading=ref(false),error=ref(''),selected=ref(null),reason=ref(''),busy=ref(false),approveSelected=ref(null),approveConfirm=ref(false),notice=ref(''),reviewLoading=ref(false)
const dailyGroups=computed(()=>groupWorkshopReports(data.value.reports))
const shownWorkshops=computed(()=>initial.allowed.map(Number))
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const statusLabel=v=>({pending:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده',registered:'ثبت‌شده',unknown:'نیازمند بررسی',checked:'بررسی‌شده (مستند)'})[v]??'نیازمند بررسی'
const stages={cut:'برش',work:'دوخت',pack:'بسته‌بندی'}
const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const months=computed(()=>{let [y,m]=initial.today.split('/').map(Number);return Array.from({length:24},()=>{const value=y+'/'+String(m).padStart(2,'0'),label=monthNames[m-1]+' '+fa(y);if(--m===0){m=12;y--}return{value,label}})})
async function refresh(){selected.value=null;approveSelected.value=null;approveConfirm.value=false;loading.value=true;error.value='';try{data.value=await $fetch(endpoint,{query:{month:month.value,...(shop.value?{workshop:shop.value}:{})},cache:'no-store',retry:0})}catch{error.value='گزارش‌ها دریافت نشد؛ دوباره تلاش کنید.';data.value={...data.value,reports:[]}}finally{loading.value=false}}
function beginVoid(r){approveSelected.value=null;selected.value=r;reason.value='';error.value='';notice.value=''}
async function beginApprove(r){if(!r.canApprove||busy.value||reviewLoading.value)return;selected.value=null;approveSelected.value=null;approveConfirm.value=false;error.value='';notice.value='';reviewLoading.value=true;try{const x=await $fetch('/api/admin/saba-operator-report-review',{query:{workshop:r.shop,date:r.date},cache:'no-store',retry:0});const exact=x.reports?.find(y=>y.id===r.id&&y.status==='pending'&&y.shop===r.shop&&y.date===r.date);if(!exact)throw Error();approveSelected.value=exact}catch{error.value='جزئیات گزارش قابل دریافت نیست؛ دوباره بررسی کنید.'}finally{reviewLoading.value=false}}
async function confirmApprove(){const r=approveSelected.value;if(!r||!approveConfirm.value||busy.value)return;busy.value=true;error.value='';try{const result=await $fetch('/api/admin/saba-operator-report-review',{method:'POST',body:{id:r.id,date:r.date,shop:r.shop,decision:'approved',reason:'',confirmed:true},retry:0,cache:'no-store'});if(!result.ok||result.status!=='approved'||result.id!==r.id)throw Error();approveSelected.value=null;approveConfirm.value=false;notice.value='گزارش تأیید و به تولید ثبت‌شده اضافه شد.';await refresh()}catch(e){error.value=e.statusCode===409?'گزارش قابل تأیید نیست یا قبلاً بررسی شده؛ دوباره بررسی کنید.':'تأیید گزارش قطعی نشد؛ دوباره بررسی کنید.'}finally{busy.value=false}}
async function confirmVoid(){if(busy.value||!selected.value||reason.value.trim().length<3)return;busy.value=true;error.value='';try{const r=selected.value,result=await $fetch(endpoint,{method:'POST',body:{id:r.id,date:r.date,shop:r.shop,reason:reason.value,confirmed:true},retry:0,cache:'no-store'});if(!result.ok||result.status!=='voided'||result.id!==r.id)throw Error();selected.value=null;reason.value='';await refresh()}catch(e){error.value=e.statusCode===409?'گزارش قابل ابطال نیست؛ وضعیت را دوباره بررسی کنید.':'ابطال تأیید نشد؛ دوباره بررسی کنید.'}finally{busy.value=false}}
useHead({link:[{rel:'icon',type:'image/svg+xml',sizes:'any',href:'/saba-surveys.svg?brand=1',tagPriority:'low'}],title:'گزارش‌های کارگاه‌ها | تولیدیار صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const links=useState('survey-nav',()=>useRequestEvent()?.context.surveyLinks??null)
</script>
<template>
 <main class="hub" dir="rtl">
  <a v-if="!initial.manager" class="back" :href="links?.planner??'/production'">بازگشت به برنامه تولید</a>
  <div class="brand"><img src="/saba-surveys-company-logo.svg" width="1689" height="385" alt="نشان شرکت صبا"></div>
  <h1>گزارش‌های کارگاه‌ها</h1>
  <div class="choices"><a v-for="shop in shownWorkshops" :key="shop" :href="'/production/workshop-report?workshop='+shop">ثبت گزارش کارگاه {{fa(shop)}}</a></div>
  <section class="listing" aria-label="گزارش‌های ثبت‌شده">
   <h2>گزارش‌های ثبت‌شده</h2>
   <div class="filters">
    <label>ماه <select v-model="month" :disabled="loading||busy||reviewLoading" @change="refresh"><option value="all">همه تاریخ‌ها</option><option v-for="m in months" :key="m.value" :value="m.value">{{m.label}}</option></select></label>
    <label v-if="shownWorkshops.length>1">کارگاه <select v-model="shop" :disabled="loading" @change="refresh"><option value="">همه کارگاه‌ها</option><option v-for="w in shownWorkshops" :key="w" :value="String(w)">کارگاه {{fa(w)}}</option></select></label>
    <button class="light" type="button" :disabled="loading||busy||reviewLoading" @click="refresh">به‌روزرسانی</button>
   </div>
   <p v-if="notice" role="status" class="ok">{{notice}}</p><p v-if="error" role="alert" class="error">{{error}}</p>
   <p v-else-if="loading" role="status">در حال دریافت گزارش‌ها…</p>
   <p v-else-if="!data.reports.length">هنوز گزارشی در این بازه ثبت نشده است.</p>
   <p v-if="data.truncated||data.invalid" class="notice">بخشی از گزارش‌ها نیازمند بررسی است.</p>
   <details v-for="(day,index) in dailyGroups" :key="day.key" class="day-group" :open="index===0">
    <summary class="daily-heading"><strong>{{day.shop?'کارگاه '+fa(day.shop):'کارگاه نامشخص'}} · {{day.precision==='unknown'?'تاریخ نامشخص':fa(day.date)}}<small v-if="day.precision==='month'"> · فقط ماه مشخص است</small></strong><span>{{fa(day.reports.length)}} گزارش · {{fa(day.approved+day.registered)}} ثبت‌شده · {{fa(day.pending+day.paperPending)}} در انتظار بررسی<span v-if="day.paper"> · {{fa(day.paper)}} مستند کاغذی</span></span></summary>
    <article v-for="r in day.reports" :key="r.shop+'|'+r.source+'|'+r.id" class="report">
    <div class="row"><strong>{{fa(r.rows.length)}} قلم کالا <small v-if="r.source==='paper'">· کاغذی / صفحه {{fa(r.page)}}</small><small v-else>· الکترونیکی</small></strong><span :class="['status',r.status]">{{statusLabel(r.status)}}</span></div>
    <details><summary>{{fa(r.rows.length)}} قلم کالا · دیدن جزئیات</summary><p v-if="r.source==='paper'" class="notice">مستند کاغذی؛ در آمار تولید محاسبه نشده است.<span v-if="r.uncertain"> نیازمند بررسی.</span></p><ul><li v-for="(item,i) in r.rows" :key="i"><span>{{item.name||item.code||'نام نامشخص'}} <small v-if="stages[item.stage??r.stage]">· {{stages[item.stage??r.stage]}}</small><small v-if="item.rollCount!=null||item.rollLengthMeters!=null"> · {{fa(item.rollCount)}} طاقه، قد {{fa(item.rollLengthMeters)}} متر</small><span v-if="item.materials?.length" class="materials"><small v-for="(m,j) in item.materials" :key="j">{{m.name||'ماده نامشخص'}} · مصرف {{fa(m.net)}} {{m.unit||''}} · ضایعات {{fa(m.waste)}}</small></span></span><b>{{fa(item.quantity)}} {{item.unit}}</b></li></ul></details><NuxtLink v-if="initial.manager&&r.source==='paper'&&r.sourceSha256" class="paper-review" :to="{path:'/dashboard/saba-paper-reports',query:{source:r.sourceSha256,page:String(r.page)}}">بررسی مستند</NuxtLink>
    <button v-if="r.canApprove" class="approve" type="button" :disabled="busy||reviewLoading" @click="beginApprove(r)">تأیید گزارش</button><button v-if="r.canVoid" class="void" type="button" :disabled="busy||reviewLoading" @click="beginVoid(r)">ابطال گزارش</button>
   </article></details>
   <div v-if="approveSelected" class="confirmation approve-box" role="group" aria-labelledby="approve-title">
    <h3 id="approve-title">تأیید گزارش کارگاه {{fa(approveSelected.shop)}} · {{fa(approveSelected.date)}}</h3>
    <p>قطعی برق {{fa(approveSelected.power)}} دقیقه</p><div v-for="(x,i) in approveSelected.rows" :key="i" class="approval-row"><strong>{{x.name}} · {{fa(x.quantity)}} {{x.unit}} · {{stages[x.stage]||'—'}}</strong><p v-if="x.stage==='cut'">قد طاقه {{fa(x.rollLengthMeters)}} متر، تعداد طاقه {{fa(x.rollCount)}}</p><p v-for="m in [...x.materials,...(x.consumables??[])]" :key="m.code">{{m.name}} — مصرف واقعی {{fa(m.net)}}، ضایعات {{fa(m.waste)}} {{m.unit}}</p></div>
    <label class="verify"><input type="checkbox" v-model="approveConfirm" :disabled="busy"> مقدار و مرحله تولید را بررسی کردم و گزارش تکراری نیست.</label><div class="actions"><button type="button" class="approve" :disabled="busy||!approveConfirm" @click="confirmApprove">تأیید نهایی</button><button type="button" class="light" :disabled="busy" @click="approveSelected=null">انصراف</button></div>
   </div>
   <div v-if="selected" class="confirmation" role="group" aria-labelledby="confirm-title">
    <h3 id="confirm-title">ابطال گزارش کارگاه {{fa(selected.shop)}} · {{fa(selected.date)}}</h3>
    <p>گزارش از فهرست حذف می‌شود، اما سابقه آن حفظ خواهد شد.</p>
    <label>دلیل ابطال <textarea v-model="reason" maxlength="500" rows="3" :disabled="busy"></textarea></label>
    <div class="actions"><button type="button" class="void" :disabled="busy||reason.trim().length<3" @click="confirmVoid">تأیید ابطال</button><button type="button" class="light" :disabled="busy" @click="selected=null">انصراف</button></div>
   </div>
  </section>
 
 </main>
</template>
<style scoped>
.hub{max-width:760px;margin:auto;padding:clamp(12px,4vw,32px);font-size:16px;overflow-wrap:anywhere}
.brand{background:white;border:1px solid #dfe7e4;border-radius:18px;padding:12px}.brand img{display:block;width:100%;max-width:420px;height:auto;margin:auto}
h1{font-size:1.55rem;margin:14px 0}h2{font-size:1.2rem;margin:0 0 12px}.back{display:inline-flex;min-height:44px;align-items:center;color:#06635f}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px;margin-bottom:16px}.choices a{display:flex;align-items:center;justify-content:center;min-height:52px;padding:10px;background:#066c68;color:white;font-weight:700;border-radius:12px;text-align:center}
.materials{display:grid;gap:4px;padding-top:4px}.paper-review{display:inline-block;color:#06635f;padding:8px 0}.listing{padding:clamp(12px,4vw,24px);background:white;border:1px solid #dfe7e4;border-radius:18px}.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-bottom:12px}label{display:grid;gap:5px;font-weight:600}select,textarea,button{font:inherit;border:1px solid #b9d1c9;border-radius:9px;padding:8px;min-height:44px;background:white;color:#163a32}button{cursor:pointer;font-weight:650}button:disabled{opacity:.55;cursor:not-allowed}.light{background:#edf6f1}.day-group{border:1px solid #dfe7e4;padding:8px 12px;border-radius:12px;margin:12px 0}.daily-heading{display:flex;flex-direction:column;gap:4px;padding:8px;color:#163a32}.daily-heading span{font-size:.86rem;color:#395e52}.report{border:1px solid #e1ece6;border-radius:12px;padding:12px;margin:10px 0}.row,li{display:flex;align-items:start;justify-content:space-between;gap:8px;flex-wrap:wrap}.status{border-radius:8px;padding:3px 8px;background:#f1f3f4;font-size:.88rem}.status.approved,.status.registered{background:#d9f3e5;color:#165c43}.status.pending{background:#fff1ce;color:#784a00}.status.rejected,.error{color:#9e2626}summary{cursor:pointer;padding:12px 0;color:#06635f}ul{padding:0;list-style:none}li{padding:8px 0;border-top:1px solid #edf2ef}li b{white-space:nowrap}small{color:#4d625b}.approve{background:#176d3f;color:white;border-color:#176d3f;margin-left:6px}.ok{color:#176d3f}.approve-box{border-color:#b9d1c9}.approval-row{border-top:1px solid #e1ece6;padding:8px 0}.approval-row p{margin:4px 0}.verify{display:flex;align-items:start;gap:8px}.void{color:#9e2626;border-color:#e3b4b4;background:#fff5f5}.confirmation{border:1px solid #e3b4b4;padding:12px;border-radius:12px;margin-top:12px}.actions{display:flex;gap:8px;margin-top:10px}.notice{color:#784a00}a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #a45309;outline-offset:3px}
</style>
