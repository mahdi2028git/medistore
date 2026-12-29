<script setup>
definePageMeta({layout:'production',path:'/production/reports',alias:['/surveys'],key:route=>route.fullPath})
import {computed,ref} from 'vue'
import SabaOwnerReportEditor from '../components/SabaOwnerReportEditor.vue'
import SabaReportUploadCompare from '../components/SabaReportUploadCompare.vue'
import SabaSavedViewControls from '../components/SabaSavedViewControls.vue'
import {groupWorkshopReports} from '../shared/saba-report-day-groups.mjs'
import {paperStatusLabel} from '../shared/saba-paper-registration.mjs'
const route=useRoute(),endpoint='/api/planning/saba-report-history'
const q={month:typeof route.query.month==='string'?route.query.month:'all',...(route.query.workshop===undefined?{}:{workshop:route.query.workshop})}
const initial=await useRequestFetch()(endpoint,{query:q,cache:'no-store',retry:0}).catch(e=>{throw createError({statusCode:e.statusCode??503,statusMessage:'دریافت گزارش‌ها ممکن نیست'})})
const data=ref(initial),month=ref(initial.month),shop=ref(typeof q.workshop==='string'?q.workshop:''),loading=ref(false),error=ref(''),ownerTarget=ref(null),filter=ref(initial.filter??'visible'),page=ref(initial.page??1),busy=ref(false),approveSelected=ref(null),approveConfirm=ref(false),notice=ref(''),reviewLoading=ref(false)
const dailyGroups=computed(()=>groupWorkshopReports(data.value.reports))
const shownWorkshops=computed(()=>initial.allowed.map(Number))
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const statusLabel=v=>({pending:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده',registered:'ثبت‌شده',unknown:'نیازمند بررسی',checked:'بررسی‌شده',voided:'باطل‌شده',deleted:'حذف‌شده'})[v]??'نیازمند بررسی'
const stages={cut:'برش',work:'دوخت',pack:'بسته‌بندی'}
const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const months=computed(()=>{let [y,m]=initial.today.split('/').map(Number);return Array.from({length:24},()=>{const value=y+'/'+String(m).padStart(2,'0'),label=monthNames[m-1]+' '+fa(y);if(--m===0){m=12;y--}return{value,label}})})
async function refresh(reset=true){reportEpoch++;if(reset)page.value=1;ownerTarget.value=null;approveSelected.value=null;approveConfirm.value=false;loading.value=true;error.value='';try{data.value=await $fetch(endpoint,{query:{month:month.value,page:page.value,filter:filter.value,...(shop.value?{workshop:shop.value}:{})},cache:'no-store',retry:0});page.value=data.value.page??1}catch{error.value='گزارش‌ها دریافت نشد؛ دوباره تلاش کنید.';data.value={...data.value,reports:[]}}finally{loading.value=false}}
// Explicit device-copy action: fetch only the current selected scope, bounded
// to the first ten pages. It never writes/reviews a production report.
async function savedReportSource(){
 const selection={month:month.value,shop:shop.value,filter:filter.value}
 if(selection.filter!=='visible'||loading.value)throw Error('scope')
 const readPage=async n=>$fetch(endpoint,{query:{month:selection.month,page:n,filter:'visible',...(selection.shop?{workshop:selection.shop}:{})},cache:'no-store',retry:0})
 const first=await readPage(1)
 if(first.month!==selection.month||first.page!==1||first.filter!=='visible'||!Array.isArray(first.allowed)||!Array.isArray(first.reports)||!Number.isSafeInteger(first.pageCount)||first.pageCount<1)throw Error('scope')
 const last=Math.min(10,first.pageCount),reports=[...first.reports]
 let partial=!!(first.truncated||first.invalid)
 for(let n=2;n<=last;n++){
  const p=await readPage(n)
  if(p.month!==first.month||p.page!==n||p.pageCount!==first.pageCount||p.filter!=='visible'||p.today!==first.today||JSON.stringify(p.allowed)!==JSON.stringify(first.allowed)||!Array.isArray(p.reports))throw Error('scope')
  reports.push(...p.reports);partial||=!!(p.truncated||p.invalid)
 }
 if(selection.month!==month.value||selection.shop!==shop.value||selection.filter!==filter.value||loading.value)throw Error('scope')
 return {...first,reports,selectedShop:selection.shop,firstPage:1,lastPage:last,truncated:partial}
}
function pageChange(n){page.value=n;void refresh(false)}
function openOwner(r,action){reportEpoch++;if(!data.value.owner||!r.canOwnerModify)return;approveSelected.value=null;ownerTarget.value={report:r,action};notice.value='';error.value=''}
async function ownerSaved(result){notifyVisibleLiveChange('production-reports');ownerTarget.value=null;notice.value=result.mode==='proposal'?'درخواست تغییر ثبت شد؛ مقادیر تأییدشده بدون تغییر باقی ماند.':result.status==='voided'?'گزارش ابطال شد.':result.status==='deleted'?'گزارش حذف شد؛ سابقه آن محفوظ است.':'ویرایش گزارش ذخیره شد.';await refresh(false)}
async function beginApprove(r){reportEpoch++;if(!r.canApprove||busy.value||reviewLoading.value)return;ownerTarget.value=null;approveSelected.value=null;approveConfirm.value=false;error.value='';notice.value='';reviewLoading.value=true;try{const x=await $fetch('/api/admin/saba-operator-report-review',{query:{workshop:r.shop,date:r.date},cache:'no-store',retry:0});const exact=x.reports?.find(y=>y.id===r.id&&y.status==='pending'&&y.shop===r.shop&&y.date===r.date);if(!exact)throw Error();approveSelected.value=exact}catch{error.value='جزئیات گزارش قابل دریافت نیست؛ دوباره بررسی کنید.'}finally{reviewLoading.value=false}}
async function confirmApprove(){reportEpoch++;const r=approveSelected.value;if(!r||!approveConfirm.value||busy.value)return;busy.value=true;error.value='';try{const result=await $fetch('/api/admin/saba-operator-report-review',{method:'POST',body:{id:r.id,date:r.date,shop:r.shop,decision:'approved',reason:'',confirmed:true},retry:0,cache:'no-store'});if(!result.ok||result.status!=='approved'||result.id!==r.id)throw Error();notifyVisibleLiveChange('production-reports');approveSelected.value=null;approveConfirm.value=false;notice.value='گزارش تأیید و به تولید ثبت‌شده اضافه شد.';await refresh()}catch(e){error.value=e.statusCode===409?'گزارش قابل تأیید نیست یا قبلاً بررسی شده؛ دوباره بررسی کنید.':'تأیید گزارش قطعی نشد؛ دوباره بررسی کنید.'}finally{busy.value=false}}
useHead({title:'گزارش‌های کارگاه‌ها | تولیدیار صبا',meta:[{name:'robots',content:'noindex, nofollow'}]})
const links=useState('survey-nav',()=>useRequestEvent()?.context.surveyLinks??null)
let reportEpoch=0
const mayReadReports=()=>!loading.value&&!busy.value&&!reviewLoading.value&&!ownerTarget.value&&!approveSelected.value
useVisibleLiveRefresh(async()=>{if(!mayReadReports())return;const before=reportEpoch,scope=[month.value,shop.value,filter.value,page.value];try{const next=await $fetch(endpoint,{query:{month:scope[0],page:scope[3],filter:scope[2],...(scope[1]?{workshop:scope[1]}:{})},cache:'no-store',retry:0});if(before===reportEpoch&&mayReadReports()&&JSON.stringify(scope)===JSON.stringify([month.value,shop.value,filter.value,page.value])){data.value=next;page.value=next.page??1;error.value=''}return true}catch(e){if([401,403].includes(e?.statusCode??e?.response?.status)){data.value={...data.value,reports:[],owner:false};error.value='دسترسی به گزارش‌ها تغییر کرده است.'}return false}},{enabled:mayReadReports,interval:60000,scopes:['production-reports','production-plan']})
</script>
<template>
 <main class="hub" dir="rtl">
  <a v-if="!initial.manager" class="back" :href="links?.planner??'/production'">بازگشت به برنامه تولید</a>
  <h1>گزارش‌های کارگاه‌ها</h1>
  <div class="choices"><a href="/production/report-entry">تقویم ثبت گزارش (بدون ورود)</a><a v-for="shop in shownWorkshops" :key="shop" :href="'/production/workshop-report?workshop='+shop">ثبت گزارش کارگاه {{fa(shop)}}</a></div>
  <section class="listing" aria-label="گزارش‌های ثبت‌شده">
   <h2>گزارش‌های ثبت‌شده</h2>
   <div class="filters">
    <label>ماه <select v-model="month" :disabled="loading||busy||reviewLoading" @change="refresh"><option value="all">همه تاریخ‌ها</option><option v-for="m in months" :key="m.value" :value="m.value">{{m.label}}</option></select></label>
    <label v-if="shownWorkshops.length>1">کارگاه <select v-model="shop" :disabled="loading" @change="refresh"><option value="">همه کارگاه‌ها</option><option v-for="w in shownWorkshops" :key="w" :value="String(w)">کارگاه {{fa(w)}}</option></select></label>
    <label v-if="data.owner">وضعیت <select v-model="filter" :disabled="loading||busy" @change="refresh"><option value="visible">همه گزارش‌ها</option><option value="voided">باطل‌شده</option><option value="deleted">حذف‌شده</option></select></label>
   </div>
   <SabaSavedViewControls v-if="data.filter==='visible'" kind="reports" :source="{...data,selectedShop:shop}" :allowed="initial.allowed" :disabled="loading||busy||reviewLoading" :load-source="savedReportSource"/>
   <p v-if="notice" role="status" class="ok">{{notice}}</p><p v-if="error" role="alert" class="error">{{error}}</p>
   <p v-else-if="loading" role="status">در حال دریافت گزارش‌ها…</p>
   <p v-else-if="!data.reports.length">هنوز گزارشی در این بازه ثبت نشده است.</p>
   <p v-if="data.truncated||data.invalid" class="notice">بخشی از گزارش‌ها نیازمند بررسی است.</p>
   <details v-for="(day,index) in dailyGroups" :key="day.key" class="day-group" :open="index===0">
    <summary class="daily-heading"><strong>{{day.shop?'کارگاه '+fa(day.shop):'کارگاه نامشخص'}} · {{day.precision==='unknown'?'تاریخ نامشخص':fa(day.date)}}<small v-if="day.precision==='month'"> · فقط ماه مشخص است</small></strong><span>{{fa(day.reports.length)}} گزارش · {{fa(day.approved+day.registered)}} ثبت‌شده · {{fa(day.pending+day.paperPending)}} در انتظار بررسی</span></summary>
    <article v-for="r in day.reports" :key="r.shop+'|'+r.source+'|'+r.id" class="report">
    <div class="row"><strong>{{fa(r.rows.length)}} قلم کالا </strong><span v-if="r.source==='paper'&&r.sepidarStatus" :class="['status','sepidar-'+r.sepidarStatus]">{{paperStatusLabel[r.sepidarStatus]}}</span><span v-else :class="['status',r.status]">{{statusLabel(r.status)}}</span></div>
    <details><summary>{{fa(r.rows.length)}} قلم کالا · دیدن جزئیات</summary><ul><li v-for="(item,i) in r.rows" :key="i"><span>{{item.name||item.code||'نام نامشخص'}} <small v-if="r.source==='paper'&&item.sepidarStatus" :class="['status','sepidar-'+item.sepidarStatus]"> · {{paperStatusLabel[item.sepidarStatus]}}</small><small v-if="stages[item.stage??r.stage]">· {{stages[item.stage??r.stage]}}</small><small v-if="item.rollCount!=null||item.rollLengthMeters!=null"> · {{fa(item.rollCount)}} طاقه، قد {{fa(item.rollLengthMeters)}} متر</small><span v-if="item.materials?.length" class="materials"><small v-for="(m,j) in item.materials" :key="j">{{m.name||'ماده نامشخص'}} · مصرف {{fa(m.net)}} {{m.unit||''}} · ضایعات {{fa(m.waste)}}</small></span></span><b>{{fa(item.quantity)}} {{item.unit}}</b></li></ul></details>
    <p v-if="r.unverifiedForm" class="notice">ثبت بدون ورود؛ نیازمند بررسی سرپرست.</p><p v-if="r.ownerCorrection" class="notice">درخواست تغییر ثبت شده است.</p><div class="report-actions"><button v-if="r.canApprove" class="approve" type="button" :disabled="busy||reviewLoading" @click="beginApprove(r)">تأیید گزارش</button><template v-if="data.owner&&r.canOwnerModify"><button type="button" class="light" @click="openOwner(r,'edit')">ویرایش</button><button type="button" class="void" @click="openOwner(r,'void')">ابطال</button><button type="button" class="void" @click="openOwner(r,'delete')">حذف</button></template></div>
   </article></details>
   <div class="pagination"><button type="button" :disabled="loading||page<=1" @click="pageChange(page-1)">قبلی</button><span>{{fa(page)}} از {{fa(data.pageCount??1)}} · {{fa(data.totalReports??data.reports.length)}} گزارش</span><button type="button" :disabled="loading||page>=(data.pageCount??1)" @click="pageChange(page+1)">بعدی</button></div>
   <SabaOwnerReportEditor v-if="ownerTarget" :key="ownerTarget.report.id+ownerTarget.action" :target="ownerTarget" @close="ownerTarget=null" @saved="ownerSaved"/>
   <div v-if="approveSelected" class="confirmation approve-box" role="group" aria-labelledby="approve-title">
    <h3 id="approve-title">تأیید گزارش کارگاه {{fa(approveSelected.shop)}} · {{fa(approveSelected.date)}}</h3>
    <p v-if="approveSelected.unverifiedForm" class="notice">این گزارش بدون ورود ثبت شده؛ صحت آن را با کارگاه بررسی کنید.</p><p>قطعی برق {{fa(approveSelected.power)}} دقیقه</p><div v-for="(x,i) in approveSelected.rows" :key="i" class="approval-row"><strong>{{x.name}} · {{fa(x.quantity)}} {{x.unit}} · {{stages[x.stage]||'—'}}</strong><p v-if="x.stage==='cut'">قد طاقه {{fa(x.rollLengthMeters)}} متر، تعداد طاقه {{fa(x.rollCount)}}</p><p v-for="m in [...x.materials,...(x.consumables??[])]" :key="m.code">{{m.name}} — مصرف واقعی {{fa(m.net)}}، ضایعات {{fa(m.waste)}} {{m.unit}}</p></div>
    <label class="verify"><input type="checkbox" v-model="approveConfirm" :disabled="busy"> مقدار و مرحله تولید را بررسی کردم و گزارش تکراری نیست.</label><div class="actions"><button type="button" class="approve" :disabled="busy||!approveConfirm" @click="confirmApprove">تأیید نهایی</button><button type="button" class="light" :disabled="busy" @click="approveSelected=null">انصراف</button></div>
   </div>
  </section>
 

  <SabaReportUploadCompare v-if="data.manager" :allowed="initial.allowed" :owner="data.owner" :today="initial.today" @saved="refresh(false)"/>
 </main>
</template>
<style scoped>
.hub{max-width:760px;margin:auto;padding:clamp(12px,4vw,32px);font-size:16px;overflow-wrap:anywhere}
h1{font-size:1.55rem;margin:14px 0}h2{font-size:1.2rem;margin:0 0 12px}.back{display:inline-flex;min-height:44px;align-items:center;color:#06635f}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px;margin-bottom:16px}.choices a{display:flex;align-items:center;justify-content:center;min-height:52px;padding:10px;background:#066c68;color:white;font-weight:700;border-radius:12px;text-align:center}
.materials{display:grid;gap:4px;padding-top:4px}.listing{padding:clamp(12px,4vw,24px);background:white;border:1px solid #dfe7e4;border-radius:18px}.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-bottom:12px}label{display:grid;gap:5px;font-weight:600}select,textarea,button{font:inherit;border:1px solid #b9d1c9;border-radius:9px;padding:8px;min-height:44px;background:white;color:#163a32}button{cursor:pointer;font-weight:650}button:disabled{opacity:.55;cursor:not-allowed}.light{background:#edf6f1}.day-group{border:1px solid #dfe7e4;padding:8px 12px;border-radius:12px;margin:12px 0}.daily-heading{display:flex;flex-direction:column;gap:4px;padding:8px;color:#163a32}.daily-heading span{font-size:.86rem;color:#395e52}.report{border:1px solid #e1ece6;border-radius:12px;padding:12px;margin:10px 0}.report-actions,.pagination{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}.pagination{justify-content:center}.row,li{display:flex;align-items:start;justify-content:space-between;gap:8px;flex-wrap:wrap}.status{border-radius:8px;padding:3px 8px;background:#f1f3f4;font-size:.88rem}.status.approved,.status.registered{background:#d9f3e5;color:#165c43}.status.pending,.status.sepidar-review{background:#fff1ce;color:#784a00}.status.sepidar-registered{background:#d9f3e5;color:#165c43}.status.sepidar-missing{background:#ffe5e5;color:#9e2626}.status.voided,.status.deleted,.status.rejected,.error{color:#9e2626}summary{cursor:pointer;padding:12px 0;color:#06635f}ul{padding:0;list-style:none}li{padding:8px 0;border-top:1px solid #edf2ef}li b{white-space:nowrap}small{color:#4d625b}.approve{background:#176d3f;color:white;border-color:#176d3f;margin-left:6px}.ok{color:#176d3f}.approve-box{border-color:#b9d1c9}.approval-row{border-top:1px solid #e1ece6;padding:8px 0}.approval-row p{margin:4px 0}.verify{display:flex;align-items:start;gap:8px}.void{color:#9e2626;border-color:#e3b4b4;background:#fff5f5}.confirmation{border:1px solid #e3b4b4;padding:12px;border-radius:12px;margin-top:12px}.actions{display:flex;gap:8px;margin-top:10px}.notice{color:#784a00}a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #a45309;outline-offset:3px}
</style>
