<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {advisoryTargetSchedule} from '../shared/saba-drape-priority.mjs'
import {targetGrid,targetBalance,targetKey,assignmentKey,totalsByUnit,changeTargetAssignment,selectedTargetDay,distributeTargetTotal} from '../shared/saba-target-calendar.mjs'
import {productionProductKind} from '../shared/saba-production-product-kind.mjs'
import {statusSnapshotRows} from '../shared/saba-status-filter.mjs'
import {normalizeProductName} from '../shared/product-name-search.mjs'
import SabaSelectedDayProduction from './SabaSelectedDayProduction.vue'
const props=defineProps({month:String,shop:String,allowedShops:Array,statusSnapshot:Object,allocationMode:{type:Boolean,default:false},catalog:Array,disabled:Boolean,visible:{type:Boolean,default:true}})
const emit=defineEmits(['loaded','dirty'])
const state=ref(null),rows=ref([]),busy=ref(false),saving=ref(false),error=ref(''),notice=ref(''),query=ref(''),selected=ref(''),quantity=ref(null),date=ref(''),editing=ref(null),drag=ref(null),hover=ref(''),expanded=ref('')
const specialCategories={custom:'اختصاصی',urgent:'فوری',website:'سایت'}
let epoch=0
const unitLabel=unit=>unit==='عدد'?'محصول تکی':unit
const fa=n=>n==null?'—':new Intl.NumberFormat('fa-IR').format(n)
const weekdays=['ش','ی','د','س','چ','پ','ج'],weekdayNames=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه']
const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const period=computed(()=>monthNames[Number(props.month?.slice(-2))-1]+' '+fa(Number(props.month?.slice(0,4))))
const dirty=computed(()=>!!state.value&&JSON.stringify(state.value.rows)!==JSON.stringify(rows.value))
watch(dirty,v=>emit('dirty',v))
const mayManage=computed(()=>state.value?.canManage===true)
const canManage=computed(()=>mayManage.value&&props.allocationMode&&!props.disabled)
const allocationType=ref('auto'),rangeEnd=ref('')
const targets=computed(()=>state.value?.targets??[])
const chosen=computed(()=>targets.value.find(t=>targetKey(t)===selected.value))
const balance=t=>targetBalance(t,rows.value,state.value.today)
const targetList=computed(()=>{const q=normalizeProductName(query.value);const saved=targets.value.map(t=>({...t,...balance(t)}));const known=new Set(saved.map(t=>t.code));const extra=(props.catalog??[]).filter(g=>String(g.shop)===props.shop&&!known.has(String(g.code))).map(g=>({code:String(g.code),name:g.name,unit:g.basis||g.unit,unallocated:null,quantity:null,actual:null,assigned:null,needsTarget:true}));return [...saved,...extra].filter(t=>!q||normalizeProductName(t.name+' '+t.code).includes(q))})
const selectedBalance=computed(()=>chosen.value?balance(chosen.value):null)
const maxQuantity=computed(()=>chosen.value?(selectedBalance.value?.unallocated??0)+(editing.value?.quantity??0):0)
const validQuantity=computed(()=>Number.isSafeInteger(quantity.value)&&quantity.value>0&&quantity.value<=maxQuantity.value)
const confirmedDays=ref({}),recordedDates=ref([])
async function loadRecordedDates(){const month=props.month,shop=props.shop;try{const x=await $fetch('/api/planning/saba-production-dates',{query:{month,workshop:shop},cache:'no-store',timeout:12000,retry:0});if(x.month===props.month&&x.shop===props.shop&&Array.isArray(x.dates))recordedDates.value=x.dates}catch{}}
watch(()=>[props.month,props.shop],()=>{recordedDates.value=[];void loadRecordedDates()},{immediate:true})
function rememberActual(x){if(x.shop===props.shop&&!x.future&&(!x.partial||x.actual.length))confirmedDays.value={...confirmedDays.value,[x.date]:x.actual}}
const days=computed(()=>state.value?targetGrid(props.month,state.value.closed,state.value.today).map(d=>({...d,actualRecorded:recordedDates.value.includes(d.date)||!!confirmedDays.value[d.date]?.length||(state.value.actualEvents??[]).some(r=>r.date===d.date&&r.quantity>0)})):[])
const openDays=computed(()=>days.value.filter(d=>d.open))
const activeDay=computed(()=>expanded.value||date.value)
const activeCell=computed(()=>days.value.find(d=>d.date===activeDay.value))
const specialRows=d=>(state.value?.specialRows??[]).filter(r=>r.date===d)
const specialDayRows=computed(()=>specialRows(activeDay.value))
const specialTotals=(d,stage)=>totalsByUnit(specialRows(d).filter(r=>(r.stage??'finished')===stage))
const specialKey=r=>[r.code,r.unit,r.category??'urgent',r.stage??'finished'].join('|')
const targetPage=computed(()=>({path:'/production/targets',query:{workshop:props.shop,month:props.month,...(activeDay.value?{date:activeDay.value}:{})}}))
const dayRows=d=>rows.value.filter(r=>r.date===d)
const rowName=r=>targets.value.find(t=>targetKey(t)===targetKey(r))?.name||r.code+' · هدف تغییر کرده'
const dayTotals=d=>totalsByUnit(dayRows(d))
const advisory=computed(()=>state.value?advisoryTargetSchedule({rows:targets.value.length?targets.value:state.value.proposedTargets??[],days:days.value.filter(d=>d.working).map(d=>d.date),today:state.value.today,month:props.month,shop:props.shop,evidence:state.value.drapeEvidence,assignedRows:rows.value}):null)
const suggestRows=d=>(advisory.value?.rows??[]).flatMap(r=>{const x=r.byDay.find(v=>v.date===d);return x?.qty>0&&!x.assigned?[{code:r.code,name:r.name,unit:r.unit,quantity:x.qty,planningOnly:r.planningOnly,priority:r.priority,provisional:r.provisional}]:[]})
const suggestTotals=d=>totalsByUnit(suggestRows(d))
const selectedDayProducts=computed(()=>state.value?selectedTargetDay(activeDay.value,state.value.today,rows.value,suggestRows(activeDay.value),state.value.actualEvents??[],[...targets.value,...(state.value.proposedTargets??[])],state.value.rows):[])
const rowStatus=r=>r.kind==='saved'?'ذخیره‌شده':r.kind==='draft'?'پیش‌نویس':r.kind==='suggested'?'پیشنهادی':'—'
const drapeDay=d=>advisory.value?.drape?.daily.find(x=>x.date===d)
function chooseProposal(r){const t=targets.value.find(x=>targetKey(x)===targetKey(r));if(!t||!canManage.value||!activeDay.value)return;selectTarget(t);date.value=activeDay.value;quantity.value=Math.min(r.quantity,maxQuantity.value)}
const categories=[{key:'cut',label:'برش'},{key:'finished',label:'محصول تکی'},{key:'intermediate',label:'محصول نیمه‌ساخته'},{key:'set',label:'ست'}]
const stageForTarget=t=>t.unit==='ست'?'set':t.unit==='عدد'?(props.shop==='1'?'intermediate':'finished'):null
const monthActual=computed(()=>{
 const local=confirmedDays.value
 const old=statusSnapshotRows(props.statusSnapshot,[props.shop]).filter(r=>r.date.startsWith(props.month+'/')&&!(r.date in local))
 const fresh=Object.entries(local).filter(([date])=>date.startsWith(props.month+'/')).flatMap(([date,list])=>list.filter(r=>Number.isFinite(r.quantity)&&r.quantity>=0).map(r=>({...r,date,stage:r.stage==='packing'?'intermediate':r.stage==='finished'&&r.unit==='ست'?'set':r.stage})))
 return [...old,...fresh]
})
const stats=computed(()=>categories.map(c=>{
 const ts=targets.value.filter(t=>stageForTarget(t)===c.key),bs=ts.map(balance),byUnit=new Map()
 for(const r of monthActual.value.filter(r=>r.stage===c.key))byUnit.set(r.unit,(byUnit.get(r.unit)??0)+r.quantity)
 return {...c,goal:ts.length?ts.reduce((n,t)=>n+t.quantity,0):null,targetActual:ts.some(t=>t.actual!=null)?ts.reduce((n,t)=>n+(t.actual??0),0):null,actual:[...byUnit].map(([unit,quantity])=>({unit,quantity})),assigned:ts.length?bs.reduce((n,b)=>n+b.assigned,0):null,remaining:ts.length?bs.reduce((n,b)=>n+b.unallocated,0):null,over:bs.reduce((n,b)=>n+b.overAllocated,0)}
}))
const productKinds=computed(()=>[...new Set(targets.value.map(t=>productionProductKind(t)))].map(label=>{const ts=targets.value.filter(t=>productionProductKind(t)===label);return {label,units:[...new Set(ts.map(t=>t.unit))].map(unit=>({unit,quantity:ts.filter(t=>t.unit===unit).reduce((n,t)=>n+t.quantity,0)}))}}))
const invalidUpcoming=computed(()=>rows.value.filter(r=>r.date>=state.value?.today&&(!targets.value.some(t=>targetKey(t)===targetKey(r))||!openDays.value.some(d=>d.date===r.date))))
const tone=code=>['tone-sea','tone-indigo','tone-sand','tone-plum'][Number(code.slice(1,3))%4]
function resetSelection(){selected.value='';quantity.value=null;date.value='';editing.value=null;drag.value=null;hover.value='';expanded.value=''}
async function load(force=false){
 if(dirty.value&&!force&&!confirm('تغییرات ذخیره نشده کنار گذاشته شود؟'))return
 const id=++epoch;busy.value=true;error.value='';notice.value=''
 try{
  const data=await $fetch('/api/planning/saba-target-calendar',{query:{month:props.month,workshop:props.shop},cache:'no-store',timeout:12000,retry:0})
  if(id!==epoch)return
  if(data.month!==props.month||data.shop!==props.shop||!Array.isArray(data.rows)||!Array.isArray(data.targets))throw Error('scope')
  state.value=data;rows.value=data.rows.map(r=>({...r}));resetSelection();expanded.value=days.value.find(d=>d.today)?.date||openDays.value[0]?.date||days.value.find(d=>d.date)?.date||'';emit('loaded',data)
 }catch{if(id===epoch)error.value='دریافت برنامه ممکن نشد. دوباره تلاش کنید.'}
 finally{if(id===epoch)busy.value=false}
}
onMounted(()=>load(true));watch(()=>[props.month,props.shop],()=>{state.value=null;rows.value=[];confirmedDays.value={};load(true)})
function selectTarget(t){if(selected.value===targetKey(t)&&!editing.value)return;selected.value=targetKey(t);quantity.value=null;editing.value=null;notice.value='';error.value='';if(!date.value||!openDays.value.some(d=>d.date===date.value))date.value=openDays.value[0]?.date||''}
function selectDay(d){expanded.value=d.date;if(canManage.value)date.value=d.open?d.date:''}
function change(from,to,n){
 if(!canManage.value||saving.value)return false
 try{
  rows.value=changeTargetAssignment(rows.value,{from,to,quantity:n},targets.value,props.month,state.value.closed,state.value.today)
  notice.value='پیش‌نویس به‌روز شد؛ برای نگهداری، ذخیره برنامه را بزنید.';error.value='';editing.value=null;quantity.value=null;return true
 }catch(e){error.value=e.message;return false}
}
function placeTotal(){
 if(!canManage.value||!chosen.value||!validQuantity.value||editing.value)return
 const g=(props.catalog??[]).find(x=>String(x.code)===chosen.value.code&&String(x.shop)===props.shop),limit=g?.dailyCapacity?.upper??g?.evidence?.daily??null
 try{rows.value=distributeTargetTotal(rows.value,chosen.value,quantity.value,props.month,state.value.closed,state.value.today,{from:date.value||state.value.today,to:rangeEnd.value||props.month+'/31',dailyLimit:Number.isFinite(limit)&&limit>0?Math.floor(limit):null});notice.value='تعداد کل میان روزهای کاری تقسیم شد؛ برای ثبت، ذخیره برنامه را بزنید. ظرفیت مشترک هنوز تأیید نشده است.';error.value='';quantity.value=null;expanded.value=date.value||openDays.value[0]?.date||''}catch(e){error.value=e.message}
}
function place(d=date.value){
 if(!chosen.value||!validQuantity.value||!d){error.value='کالا، روز کاری و تعداد معتبر را انتخاب کنید.';return}
 const from=editing.value,to={code:chosen.value.code,unit:chosen.value.unit,date:d};change(from,to,quantity.value);expanded.value=d
}
function edit(r){if(!canManage.value||r.date<state.value.today)return;allocationType.value='manual'
 const t=targets.value.find(t=>targetKey(t)===targetKey(r));if(!t){error.value='این هدف دیگر موجود نیست؛ این برنامه را حذف کنید.';return}
 selectTarget(t);editing.value={...r};date.value=r.date;quantity.value=r.quantity;expanded.value=r.date
}
function remove(r){if(r.date<state.value.today)return;if(change(r,null,null))notice.value='تخصیص روز حذف شد؛ هدف ماه تغییر نکرد. برای ثبت حذف، ذخیره برنامه را بزنید.'}
function dragStart(event,t,from=null){
 if(!canManage.value||saving.value)return event.preventDefault()
 if(from){drag.value={from,code:from.code,unit:from.unit,quantity:from.quantity}}
 else {if(selected.value!==targetKey(t)||!validQuantity.value){event.preventDefault();error.value='ابتدا همین کالا و تعداد آن را انتخاب کنید.';return}drag.value={from:editing.value,code:t.code,unit:t.unit,quantity:quantity.value}}
 event.dataTransfer?.setData('text/plain','saba-target-assignment');if(event.dataTransfer)event.dataTransfer.effectAllowed=from?'move':'copy'
}
function dragOver(event,d){if(!drag.value||!d.open||!canManage.value)return;event.preventDefault();hover.value=d.date;if(event.dataTransfer)event.dataTransfer.dropEffect=drag.value.from?'move':'copy'}
function drop(event,d){if(!drag.value||!d.open||!canManage.value)return;event.preventDefault();const p=drag.value;if(change(p.from,{code:p.code,unit:p.unit,date:d.date},p.quantity)){expanded.value=d.date;date.value=d.date}drag.value=null;hover.value=''}
async function save(){
 if(!canManage.value||(!dirty.value&&!state.value?.stale)||saving.value)return
 saving.value=true;error.value='';notice.value=''
 try{
  const result=await $fetch('/api/planning/saba-target-calendar',{method:'PUT',query:{month:props.month,workshop:props.shop},body:{revision:state.value.revision,targetRevision:state.value.targetRevision,closureRevision:state.value.closureRevision,rows:rows.value},retry:0})
  if(result.month!==props.month||result.shop!==props.shop||!Array.isArray(result.rows))throw Error('scope')
  state.value=result;rows.value=result.rows.map(r=>({...r}));emit('loaded',result);notifyVisibleLiveChange('production-plan');notice.value='برنامه ذخیره شد؛ این برنامه ثبت تولید واقعی نیست.'
 }catch(e){error.value=e?.statusCode===409?'هدف یا برنامه توسط شخص دیگری تغییر کرده است. پیش‌نویس فعلی محفوظ است؛ تغییرات را بررسی کنید.':e?.statusCode===400?'تعداد، هدف یا روز کاری را بررسی کنید؛ برنامه ذخیره نشد.':'ذخیره ممکن نشد؛ پیش‌نویس محفوظ است.'}
 finally{saving.value=false}
}
const mayRead=()=>props.visible&&!busy.value&&!saving.value&&!dirty.value&&!editing.value&&!drag.value&&quantity.value==null
useVisibleLiveRefresh(async()=>{if(!mayRead())return;const id=epoch,revision=state.value?.revision,specialRevisions=JSON.stringify(state.value?.specialRevisions),shop=props.shop,month=props.month;try{const next=await $fetch('/api/planning/saba-target-calendar',{query:{month,workshop:shop},cache:'no-store',timeout:12000,retry:0});if(id===epoch&&revision===state.value?.revision&&specialRevisions===JSON.stringify(state.value?.specialRevisions)&&mayRead()&&next.shop===shop&&next.month===month&&Array.isArray(next.rows)&&Array.isArray(next.targets)){state.value=next;rows.value=next.rows.map(r=>({...r}));error.value='';emit('loaded',next)}return true}catch(e){if(id===epoch&&mayRead()&&[401,403].includes(e?.statusCode??e?.response?.status)){state.value=null;rows.value=[];error.value='دسترسی برنامه تغییر کرده است.'}return false}},{enabled:mayRead,interval:120000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="target-board" dir="rtl" aria-label="تقویم برنامه تولید">
  <header v-if="allocationMode" class="board-title"><div class="board-intro"><small>کارگاه {{fa(Number(shop))}} · {{period}}</small><h2>تقویم تولید</h2><p v-if="allocationMode">تعداد برنامه را مشخص کنید و میان روزهای کاری پخش کنید.</p></div><div class="board-status"><span :class="{draft:dirty}">{{dirty?'پیش‌نویس ذخیره‌نشده':state?.revision?'برنامه ذخیره‌شده':'بدون تخصیص'}}</span><button v-if="dirty" type="button" class="quiet" :disabled="busy||saving" @click="load()">انصراف از پیش‌نویس</button></div></header>
  <p v-if="busy" role="status">در حال دریافت هدف‌ها…</p>
  <div v-if="error" class="alert retry-alert" role="alert">{{error}} <button type="button" class="quiet" :disabled="busy||saving" @click="load()">تلاش مجدد</button></div><p v-if="notice" class="notice" role="status">{{notice}}</p>
  <template v-if="state&&!busy">
   <p v-if="!canManage" class="notice">برنامه ذخیره‌شده کارگاه؛ فقط مشاهده.</p>
   <p v-if="state.stale||invalidUpcoming.length||stats.some(s=>s.over)" class="alert">هدف یا روزهای کاری تغییر کرده‌اند؛ قبل از ذخیره، تخصیص‌های ناسازگار را اصلاح کنید. چیزی خودکار حذف نشده است.</p>
   <p v-if="state.receiptIssue" class="notice">بخشی از ثبت‌های تولید در دسترس نیست؛ مقدار واقعی ممکن است بیشتر باشد.</p><p v-if="state.proposedTargets?.length" class="notice">هدف ذخیره‌شده برای این ماه نداریم؛ برنامه پیشنهادی از سابقه همان کالا در ماه‌های قبل نمایش داده می‌شود و هنوز قابل تخصیص نیست.</p><p v-if="advisory?.drape" class="small-note">اولویت شان: {{fa(advisory.drape.evidence.daily)}} عدد در روز از {{fa(advisory.drape.evidence.days)}} روز کاری ثبت‌شده {{advisory.drape.evidence.month}} · تا پایان دهه اول {{fa(advisory.drape.firstDecade)}} · پس از آن {{fa(advisory.drape.spill)}}. کارهای دیگر موازی‌اند؛ ظرفیت مشترک تأیید نشده است.</p><p v-if="advisory?.conflict" class="alert">برخی تخصیص‌های دستی از مانده یا برآورد ظرفیت بیشترند؛ پیشنهاد اضافی برای آن‌ها لحاظ نشده است.</p><p v-if="state.catalogIssue" class="notice">وضعیت فعال کالاها در دسترس نیست؛ تخصیص‌ها فقط برنامه‌ای هستند.</p>
   <p v-if="!targets.length" class="notice">هدف ماهانه‌ای ثبت نشده است.</p>
   <div class="board-kpis"><article v-for="s in stats" :key="s.key"><div class="kpi-top"><b>{{s.label}}</b><span>هدف {{fa(s.goal)}}</span></div><div v-if="s.goal!==null" class="kpi-track" aria-hidden="true"><i :style="{width:Math.min(100,((s.assigned??0)+(s.targetActual??0))*100/Math.max(1,s.goal))+'%'}"></i></div><div class="kpi-values"><span>تولید ثبت‌شده <b>{{s.actual.length?s.actual.map(r=>fa(r.quantity)+' '+r.unit).join(' · '):'نامشخص'}}</b></span><span>تخصیص <b>{{fa(s.assigned)}}</b></span><span>مانده قابل تخصیص <b>{{fa(s.remaining)}}</b></span></div></article></div>
   <div v-if="productKinds.length" class="product-kind-list" aria-label="نوع محصولات هدف"><strong>اهداف بر اساس نوع محصول</strong><span v-for="k in productKinds" :key="k.label"><b>{{k.label}}</b> {{k.units.map(r=>fa(r.quantity)+' '+r.unit).join(' · ')}}</span></div><p class="small-note">مانده، سقف تقریبی بر اساس رسیدها و گزارش‌های نهایی تأییدشده موجود است؛ نبود گزارش به معنی تولید صفر نیست. ظرفیت مشترک کارگاه تأیید نشده است.</p>
   <div class="board-layout" :class="{'has-picker':canManage}">
    <aside v-if="canManage" class="target-picker">
      <div class="picker-top"><div><h3>تخصیص برنامه</h3><p>همه کالاهای کارگاه را ببینید؛ برای تخصیص، ابتدا هدف کالا را ذخیره کنید.</p></div><span class="picker-count">{{fa(targetList.length)}} قلم</span></div>
      <input v-model="query" type="search" aria-label="جستجوی هدف ماهانه" placeholder="نام یا کد کالا">
      <div class="target-list"><button v-for="t in targetList" :key="targetKey(t)" type="button" class="target-card" :disabled="t.needsTarget" :class="[tone(t.code),{chosen:targetKey(t)===selected}]" :aria-pressed="targetKey(t)===selected" :draggable="allocationType==='manual'&&targetKey(t)===selected&&validQuantity&&!saving" @dragstart="dragStart($event,t)" @dragend="drag=null;hover=''" @click="selectTarget(t)">
        <span class="goal-identity"><strong class="target-name">{{t.name}}<small v-if="targetKey(t)===selected&&validQuantity" class="drag-grip" aria-hidden="true">⠿</small></strong><span class="target-meta"><bdi>{{t.code}}</bdi><span>{{t.unit}}</span><small v-if="t.needsTarget">ابتدا هدف را ذخیره کنید</small><small v-if="t.planningOnly" class="advisory">هدف برنامه‌ای</small></span></span><span class="goal-metrics"><span class="goal-figure primary-figure"><small>هدف ماه</small><bdi>{{fa(t.quantity)}}</bdi></span><span class="goal-figure primary-figure remaining-figure"><small>مانده</small><bdi>{{fa(t.unallocated)}}</bdi></span><span class="goal-figure secondary-figure"><small>ثبت‌شده</small><bdi>{{t.actual===null?'—':fa(t.actual)}}</bdi></span><span class="goal-figure secondary-figure"><small>تخصیص</small><bdi>{{fa(t.assigned)}}</bdi></span></span>
      </button><p v-if="!targetList.length">کالایی یافت نشد.</p></div><small v-if="targetList.some(t=>t.actual===null)" class="goal-legend">— تولید ثبت‌شده در دسترس نیست.</small>
      <div v-if="chosen" class="picker-form">
       <strong>{{editing?'ویرایش تخصیص':'تخصیص جدید'}} · {{chosen.name}}</strong>
       <small>تولید ثبت‌شده: {{chosen.actual===null?'نامشخص':fa(chosen.actual)}} · سقف قابل ورود {{fa(maxQuantity)}} {{chosen.unit}}</small>
       <label v-if="!editing">روش تخصیص<select v-model="allocationType"><option value="auto">خودکار بین روزهای کاری</option><option value="manual">دستی برای یک روز</option></select></label><label>{{allocationType==='auto'&&!editing?'تعداد کل برنامه':'تعداد برنامه روز'}}<input v-model.number="quantity" type="number" inputmode="numeric" min="1" :max="maxQuantity" step="1"></label>
       <label>{{allocationType==='auto'&&!editing?'از روز کاری':'روز کاری'}}<select v-model="date" @change="expanded=date"><option value="">انتخاب تاریخ</option><option v-for="d in openDays" :key="d.date" :value="d.date">{{fa(d.n)}} {{period}}</option></select></label>
       <label v-if="allocationType==='auto'&&!editing">تا روز کاری<select v-model="rangeEnd"><option value="">پایان ماه</option><option v-for="d in openDays.filter(x=>!date||x.date>=date)" :key="d.date" :value="d.date">{{fa(d.n)}} {{period}}</option></select></label><button v-if="allocationType==='auto'&&!editing" type="button" class="primary" :disabled="!validQuantity||saving" @click="placeTotal">پخش خودکار در تقویم</button><button v-else type="button" class="primary" :disabled="!validQuantity||!date||saving" @click="place()">{{editing?'تغییر تخصیص':'قرار دادن در تقویم'}}</button><button v-if="!editing" type="button" class="quiet" @click="selected='';quantity=null">لغو انتخاب</button>
       <button v-if="editing" type="button" class="quiet" @click="editing=null;quantity=null">لغو ویرایش</button>
       <small v-if="validQuantity&&allocationType==='manual'" class="drag-hint">یا کارت انتخاب‌شده را روی روز بکشید.</small>
      </div>
    </aside>
    <div class="board-calendar">
      <div class="calendar-head"><span v-for="(w,i) in weekdays" :key="w" :aria-label="weekdayNames[i]">{{w}}</span></div>
      <div class="calendar-grid">
       <template v-for="d in days" :key="d.key">
        <div v-if="d.blank" class="calendar-cell empty" aria-hidden="true"></div>
        <div v-else class="calendar-cell" :class="{closed:!d.working&&!d.actualRecorded,past:d.past,today:d.today,focused:activeDay===d.date,recorded:d.actualRecorded,drop:hover===d.date}" @dragover="dragOver($event,d)" @dragleave="hover=''" @drop="drop($event,d)" @click="selectDay(d)">
         <button type="button" class="day-number" :aria-label="d.date+(d.actualRecorded?' تولید ثبت‌شده':d.open?' روز کاری':d.working?' روز گذشته':' تعطیل')" :aria-pressed="activeDay===d.date" @click.stop="selectDay(d)"><b>{{fa(d.n)}}</b><small>{{d.actualRecorded?'تولید ثبت‌شده':!d.working?'تعطیل':d.past||d.today?'بدون گزارش':''}}</small></button>
         <div v-if="dayTotals(d.date).length" class="day-totals"><span v-for="t in dayTotals(d.date)" :key="t.unit">{{fa(t.quantity)}} {{unitLabel(t.unit)}}</span></div><div v-if="specialRows(d.date).length" class="day-special"><span v-for="t in specialTotals(d.date,'finished')" :key="'s'+t.unit">ویژه {{fa(t.quantity)}} {{unitLabel(t.unit)}}</span><span v-for="t in specialTotals(d.date,'intermediate')" :key="'i'+t.unit">میانی {{fa(t.quantity)}} {{unitLabel(t.unit)}}</span></div><div v-if="d.open&&suggestTotals(d.date).length" class="day-proposal"><small>پیشنهاد</small><span v-for="t in suggestTotals(d.date)" :key="t.unit">{{fa(t.quantity)}} {{unitLabel(t.unit)}}</span></div><div v-if="d.open&&drapeDay(d.date)?.qty" class="drape-bar" :class="{over:drapeDay(d.date).qty>advisory.drape.evidence.daily}" :title="'شان '+fa(drapeDay(d.date).qty)+' از '+fa(advisory.drape.evidence.daily)+' عدد'"><small>شان {{fa(drapeDay(d.date).qty)}} / {{fa(advisory.drape.evidence.daily)}}</small><i><b :style="{width:Math.min(100,drapeDay(d.date).qty*100/advisory.drape.evidence.daily)+'%'}"/></i></div>
         <div class="day-chips"><button v-for="r in dayRows(d.date).slice(0,3)" :key="assignmentKey(r)" type="button" class="assignment-chip" :class="tone(r.code)" :draggable="canManage&&!d.past&&!saving" :title="rowName(r)+' · '+fa(r.quantity)+' '+r.unit" @click.stop="selectDay(d);edit(r)" @dragstart="dragStart($event,null,r)" @dragend="drag=null;hover=''"><span>{{rowName(r)}}</span><b>{{fa(r.quantity)}}</b></button></div>
         <button v-if="dayRows(d.date).length>3" type="button" class="more" @click.stop="selectDay(d)">+{{fa(dayRows(d.date).length-3)}}</button>
        </div>
       </template>
      </div>
      <SabaSelectedDayProduction v-if="activeDay" :date="activeDay" :shop="shop" :allowed-shops="allowedShops" :enabled="visible" @loaded="rememberActual"/>
      <section v-if="activeDay" class="selected-day" aria-live="polite">
       <div class="selected-heading"><div><h3>برنامه و اهداف روز {{activeDay.replace(/[0-9]/g,x=>'۰۱۲۳۴۵۶۷۸۹'[+x])}}</h3><small>{{activeCell?.actualRecorded?'تولید ثبت‌شده':activeCell?.past?'سوابق روز گذشته':!activeCell?.working?'تعطیل':'برنامه همین روز'}}</small></div><span class="selected-count">{{fa(selectedDayProducts.length+specialDayRows.length)}} ردیف</span></div>
       <p v-if="!selectedDayProducts.length&&!specialDayRows.length" class="day-empty">{{activeCell?.actualRecorded||activeCell?.past?'هدف جداگانه‌ای برای این روز تعیین نشده است.':!activeCell?.working?'روز تعطیل است.':'برنامه‌ای برای این روز تعیین نشده است.'}}</p>
       <div v-if="selectedDayProducts.length" class="day-list">
        <div class="day-list-head" aria-hidden="true"><span>کالا</span><span>مقدار برنامه</span><span v-if="activeDay<=state.today">تولید ثبت‌شده</span><span>نوع برنامه</span><span v-if="canManage">عملیات</span></div>
        <article v-for="r in selectedDayProducts" :key="targetKey(r)" class="day-product-row" :class="tone(r.code)">
         <div class="day-product-name"><strong>{{r.name}}</strong><small><bdi>{{r.code}}</bdi> · {{r.unit}}<template v-if="r.planningOnly"> · هدف برنامه‌ای</template></small></div>
         <div class="day-amount"><small>برنامه</small><b>{{r.plan===null?'—':fa(r.plan)+' '+r.unit}}</b></div>
         <div v-if="activeDay<=state.today" class="day-amount actual"><small>ثبت‌شده</small><b>{{r.actual===null?'—':fa(r.actual)+' '+r.unit}}</b></div>
         <div class="day-kind"><span v-if="r.kind" class="kind-chip" :class="r.kind">{{rowStatus(r)}}</span><small v-if="r.proposal?.priority">اولویت شان</small></div>
         <div v-if="canManage" class="day-actions">
          <template v-if="r.assignment&&activeDay>=state.today"><button type="button" class="quiet" @click="edit(r.assignment)">ویرایش / انتقال</button><button type="button" class="quiet danger delete-assignment" @click="remove(r.assignment)" :aria-label="'حذف تخصیص روز '+r.name"><span aria-hidden="true">🗑</span> حذف تخصیص روز</button></template>
          <button v-else-if="r.proposal&&!r.proposal.provisional&&activeCell?.open" type="button" class="quiet" @click="chooseProposal(r.proposal)">تغییر روز / تعداد</button>
         </div>
        </article>
       </div>
       <div v-if="specialDayRows.length" class="day-special-list"><h4>برنامه اختصاصی / ویژه روز</h4><article v-for="r in specialDayRows" :key="specialKey(r)" class="special-row"><div><strong>{{r.name}}</strong><small><bdi>{{r.code}}</bdi> · {{r.stage==='intermediate'?'مرحله میانی':specialCategories[r.category??'urgent']}}<template v-if="r.held"> · نیازمند بررسی کالا</template></small></div><b>{{fa(r.quantity)}} {{r.unit}}</b></article><small>جدا از هدف ماه؛ ظرفیت و پوشش سفارش هنوز تأیید نشده است.</small><NuxtLink v-if="canManage" :to="targetPage" class="special-manage">ثبت یا ویرایش هدف ویژه در صفحه اهداف</NuxtLink></div>
       <NuxtLink v-if="canManage&&!specialDayRows.length&&activeCell?.open" :to="targetPage" class="special-manage">ثبت هدف ویژه این روز</NuxtLink>
       <small v-if="canManage&&selectedDayProducts.some(r=>r.kind==='suggested')" class="small-note">پیشنهادها هنوز ذخیره نشده‌اند. برای تغییرشان روز و تعداد را انتخاب کنید.</small>
       <small v-if="canManage&&selectedDayProducts.some(r=>r.assignment)" class="small-note">حذف فقط تخصیص همان روز را برمی‌دارد؛ هدف ماه باقی می‌ماند.</small>
      </section>

      <p v-if="!openDays.length" class="small-note">روز کاری قابل تخصیص در این ماه باقی نمانده یا تقویم تأیید نشده است.</p>
    </div>
   </div>
   <div v-if="canManage" class="save-bar"><span>{{dirty?'تغییرات هنوز ذخیره نشده‌اند.':'برنامه‌های ذخیره‌شده برای کارگاه قابل مشاهده‌اند.'}}</span><button type="button" class="primary" :disabled="(!dirty&&!state.stale)||saving" @click="save">{{saving?'در حال ذخیره…':state.stale&&!dirty?'تأیید دوباره برنامه':'ذخیره برنامه'}}</button></div>
  </template>
 </section>
</template>
<style scoped>
.target-board{--deep:#154b51;--mint:#e1f3eb;background:#fff;border:1px solid #d6e5e3;border-radius:20px;padding:clamp(12px,2vw,24px);color:#24454b;min-width:0;margin:12px 0}
.board-title,.picker-top,.kpi-top,.save-bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.board-title h2{color:var(--deep);margin:4px 0;font-size:clamp(20px,3vw,30px)}.board-title p,.small-note{color:#516c72;font-size:12px;line-height:1.75;margin:6px 0}.board-title small{color:#278277;font-weight:700}.board-status{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.board-status>span{padding:7px 10px;background:#e4f2eb;border-radius:999px;font-size:11px;font-weight:700}.board-status>span.draft{background:#fff0d6;color:#805519}
.target-board button,.target-board select,.target-board input{font:inherit;box-sizing:border-box;min-width:0;border-radius:9px;border:1px solid #c9dedb;color:inherit;background:#fff}
.target-board button{cursor:pointer;min-height:36px;padding:6px 9px}.target-board button:disabled{opacity:.5;cursor:default}.target-board button:focus-visible,.target-board input:focus-visible,.target-board select:focus-visible{outline:2px solid #238e85;outline-offset:2px}.target-board .primary{background:#146b62;color:white;border:1px solid #146b62;font-weight:700;min-height:44px}.target-board .quiet{color:#215e60;background:#f6faf9;font-size:12px}.target-board .danger{color:#9e3a32}.alert,.notice{padding:10px 12px;border-radius:10px;font-size:13px;background:#fff0d6;color:#785019}.notice{background:#e8f4eb;color:#315d4e}
.board-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:10px;margin:12px 0}.board-kpis article{padding:12px;border:1px solid #cde2de;border-radius:13px;background:linear-gradient(140deg,#f6fcf9,#edf6f5)}.kpi-top{font-weight:700}.kpi-track{height:6px;background:#d8e6e2;border-radius:99px;margin:10px 0;overflow:hidden}.kpi-track i{height:100%;display:block;background:linear-gradient(90deg,#2c8a83,#68bfa2);border-radius:99px}.kpi-values{display:flex;gap:10px;justify-content:space-between;font-size:11px}.kpi-values span{display:grid;gap:2px}.kpi-values b{font-size:15px;color:#154b51}
.board-layout{display:grid;grid-template-columns:minmax(210px,260px) minmax(0,1fr);gap:14px;align-items:start}.board-layout:has(.board-calendar:only-child){grid-template-columns:1fr}.target-picker{display:grid;gap:10px;background:#f6faf9;border:1px solid #dae7e5;border-radius:14px;padding:10px}.picker-top h3,.selected-day h3{margin:0;color:#154b51;font-size:15px}.picker-top span{font-size:12px}.target-picker input,.target-picker select{width:100%;padding:8px;min-height:42px}
.target-list{display:grid;gap:7px;max-height:300px;overflow:auto;overscroll-behavior:contain}.target-board .target-card{display:grid;text-align:right;gap:4px;border-inline-start:5px solid var(--accent,#2b8a80);background:var(--soft,#edf7f4);font-size:12px;line-height:1.5}.target-card>span:first-child{font-weight:700}.target-card small{font-size:11px}.target-card.chosen{box-shadow:inset 0 0 0 2px var(--accent,#2b8a80)}.target-card[draggable=true]{cursor:grab}.target-card .target-metrics{display:flex;justify-content:space-between;gap:5px;font-size:10px}.advisory{color:#986a21}.picker-form{display:grid;gap:8px;padding:10px;border:1px solid #b9d8d0;border-radius:12px;background:white;font-size:12px}.picker-form label{display:grid;gap:4px}.drag-hint{color:#29776e}
.tone-sea{--soft:#e1f2eb;--accent:#278878}.tone-indigo{--soft:#edf0fb;--accent:#667ed2}.tone-sand{--soft:#fbf0d9;--accent:#b38132}.tone-plum{--soft:#f4eaf5;--accent:#a06ba6}
.calendar-head,.calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.calendar-head{padding-bottom:6px;text-align:center;font-size:13px;font-weight:700;color:#496771}.calendar-cell{background:#f9fcfb;border:1px solid #d8e7e4;border-radius:10px;min-width:0;min-height:112px;padding:4px;box-sizing:border-box;display:flex;flex-direction:column;gap:3px;overflow:hidden}.calendar-cell.empty{background:transparent;border:0}.calendar-cell.closed{background:#edf0f0;color:#859095}.calendar-cell.past{background:#f3f5f4}.calendar-cell.today{border:2px solid #2b998a;background:#edf8f1}.calendar-cell.focused{box-shadow:inset 0 0 0 2px #8acbc0}.calendar-cell.drop{border:2px dashed #1e8c82;background:#d9f3ea}.target-board .day-number{display:flex;align-items:center;justify-content:space-between;gap:1px;min-height:30px;border:0;background:transparent;padding:3px;width:100%;font-size:14px}.day-number small{font-size:9px}.day-totals{display:grid;gap:2px;font-size:10px;font-weight:700;color:#42676b}.day-chips{display:grid;gap:3px}.target-board .assignment-chip{display:flex;align-items:center;gap:3px;font-size:9px;text-align:right;min-height:22px;background:var(--soft);border:0;border-inline-start:3px solid var(--accent);padding:3px;min-width:0}.assignment-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.assignment-chip b{white-space:nowrap;font-size:10px}.target-board .more{min-height:22px;font-size:10px;border:0;background:transparent;padding:0}.selected-day{margin-top:10px;padding:10px;background:#f7fbfa;border-radius:10px}.day-detail{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;background:var(--soft);border-inline-start:4px solid var(--accent);border-radius:8px;padding:7px;margin-top:6px;font-size:12px}.day-detail span{display:grid;gap:2px}.day-detail button{margin:0 2px}.save-bar{margin-top:12px;border-top:1px solid #d8e7e4;padding-top:12px;font-size:12px}
@media(max-width:900px){.board-layout{grid-template-columns:1fr}.target-list{grid-template-columns:repeat(2,minmax(0,1fr));max-height:195px}.picker-form{grid-template-columns:1fr 1fr}.picker-form strong,.picker-form small{grid-column:1/-1}.picker-form .primary{grid-column:1/-1}.calendar-cell{min-height:84px}}
@media(max-width:520px){.target-board{padding:8px;border-radius:12px}.calendar-head,.calendar-grid{gap:3px}.calendar-cell{padding:2px;min-height:70px;border-radius:6px}.target-board .day-number{flex-direction:column;font-size:12px;min-height:24px;line-height:1}.day-number small{font-size:8px}.day-totals{font-size:8px;line-height:1.3}.assignment-chip span{display:none}.target-board .assignment-chip{justify-content:center;min-height:15px;padding:1px}.assignment-chip b{font-size:8px}.day-chips{max-height:35px;overflow:hidden}.kpi-values{font-size:10px}.kpi-values b{font-size:13px}}
 .day-proposal{font-size:10px;display:grid;gap:1px;color:#52756c;background:#edf7f0;border:1px dashed #b6d6c1;border-radius:6px;padding:3px}.day-proposal small{font-weight:700}.drape-bar{font-size:9px;color:#24655b}.drape-bar i{display:block;height:4px;background:#dce9e4;border-radius:8px;overflow:hidden}.drape-bar b{display:block;height:100%;background:#259675}.drape-bar.over{color:#a34830}.drape-bar.over b{background:#c76643}.proposal-detail{background:#edf7f0;border-inline-start:4px dashed #7ebd9c}.selected-day h4{margin:10px 0 4px;color:#31664f;font-size:13px}@media(max-width:600px){.day-proposal{font-size:8px;padding:2px}.drape-bar small{font-size:7px}}

/* Readable wide calendar, constrained responsive cells and full selected-day list. */
.target-board{font-family:Vazirmatn,Tahoma,system-ui,sans-serif;font-size:15px;line-height:1.75;padding:clamp(10px,1.8vw,22px)}
.board-layout{grid-template-columns:minmax(275px,340px) minmax(0,1fr);gap:18px}.board-calendar,.target-picker{min-width:0}.target-picker{padding:14px;gap:12px}
.picker-top{align-items:flex-start}.picker-top h3,.selected-heading h3{font-size:18px;line-height:1.45;margin:0}.picker-top p{font-size:12px;margin:5px 0;color:#526b70;line-height:1.6}.picker-count,.selected-count{display:inline-flex;white-space:nowrap;align-items:center;padding:4px 10px;background:#dceee7;color:#235e53;border-radius:20px;font-size:12px;font-weight:700}
.target-list{gap:9px;max-height:520px;scrollbar-width:thin;padding:2px}.target-board .target-card{padding:10px;gap:7px;min-width:0;background:#fff;border:1px solid #d5e5e0;border-inline-start:5px solid var(--accent);box-shadow:0 2px 6px #173f3610}.target-board .target-card.chosen{background:var(--soft)}.target-name{font-size:14px;line-height:1.6;overflow-wrap:anywhere}.target-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:#577276}.target-meta bdi{direction:ltr;unicode-bidi:isolate;color:#3b5f65}.target-meta .advisory{font-size:11px;background:#fff1d8;padding:1px 5px;border-radius:5px}
.target-card .target-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 8px;font-size:11px;padding-top:5px;border-top:1px solid #dce7e4}.target-metrics span{display:flex;justify-content:space-between;align-items:baseline;gap:3px;white-space:nowrap}.target-metrics b{font-size:13px;color:#254f53}.target-metrics .target-remaining{color:#17665b;font-weight:700}.picker-form{font-size:14px;padding:12px;gap:10px}
.board-title p,.small-note{font-size:13px}.board-status>span{font-size:12px}.kpi-values{font-size:13px}.kpi-values b{font-size:17px}
.calendar-head,.calendar-grid{gap:7px}.calendar-cell{min-height:128px;padding:6px;cursor:pointer}.target-board .day-number{font-size:18px;min-height:36px}.day-number small{font-size:11px}.day-totals,.day-proposal{font-size:12px}.target-board .assignment-chip{font-size:11px;min-height:27px}.assignment-chip b{font-size:12px}.drape-bar{font-size:10px}
.selected-day{padding:14px;margin-top:16px;border:1px solid #dbe8e4;background:#f7fbfa}.selected-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.selected-heading small{font-size:12px;color:#53716f}.day-list{display:grid;gap:5px;min-width:0}.day-list-head,.day-product-row{display:flex;align-items:center;gap:12px;min-width:0}.day-list-head{font-size:12px;color:#557176;font-weight:700;padding:0 10px}.day-list-head>span:first-child,.day-product-name{flex:2;min-width:0}.day-list-head>span:not(:first-child),.day-amount,.day-kind,.day-actions{flex:1;min-width:0}.day-product-row{background:#fff;border:1px solid #d9e7e3;border-inline-start:4px solid var(--accent);border-radius:8px;padding:10px}.day-product-name{display:grid;gap:3px}.day-product-name strong{font-size:14px;line-height:1.5;overflow-wrap:anywhere}.day-product-name small,.day-amount small,.day-kind small{font-size:11px;color:#557176}.day-amount{display:grid;gap:1px;color:#225a51}.day-amount b{font-size:16px;white-space:nowrap}.day-amount.actual{color:#2c708a}.day-kind{display:grid;align-content:center;justify-items:start;gap:3px}.kind-chip{display:inline-block;font-size:11px;font-weight:700;border-radius:6px;padding:2px 7px;background:#e4f1ec;color:#205d4b;white-space:nowrap}.kind-chip.draft{background:#fff0d6;color:#805519}.kind-chip.suggested{background:#e8eef8;color:#405b8a}.day-actions{display:flex;flex-wrap:wrap;gap:5px}.day-actions button{margin:0}.day-empty{padding:10px;margin:0;color:#547276;font-size:14px}
@media(max-width:1100px){.board-layout{grid-template-columns:1fr}.target-list{grid-template-columns:repeat(2,minmax(0,1fr));max-height:310px}.calendar-cell{min-height:100px}}
@media(max-width:700px){.target-board{font-family:Tahoma,system-ui,sans-serif;font-size:14px}.board-layout{gap:12px}.target-picker{padding:10px}.target-list{gap:6px;max-height:280px}.target-name{font-size:13px}.target-card .target-metrics{grid-template-columns:1fr;gap:2px}.target-metrics span{font-size:11px}.calendar-head,.calendar-grid{gap:4px}.calendar-cell{min-height:82px;padding:2px}.target-board .day-number{font-size:15px;min-height:32px}.day-number small{font-size:9px}.day-totals,.day-proposal{font-size:10px}.target-board .assignment-chip{min-height:18px;padding:1px}.assignment-chip b{font-size:10px}.drape-bar{font-size:9px}.day-list-head{display:none}.day-product-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.day-product-name,.day-actions{grid-column:1/-1}.day-product-name strong{font-size:14px}.day-amount b{font-size:15px}.day-kind{grid-column:1/-1}.selected-heading h3{font-size:16px}.selected-day{padding:10px}}
@media(max-width:420px){.target-list{grid-template-columns:1fr}.target-card .target-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.calendar-grid{gap:3px}.calendar-cell{min-height:75px}.day-totals,.day-proposal{font-size:9px}.drape-bar small{display:none}}
.drag-grip{float:left;font-size:19px;color:#1b7569;line-height:1}.target-board .delete-assignment{color:#a03933;border-color:#e4b9b2;background:#fff2ef;min-height:40px}.delete-assignment span{font-size:14px}
/* Keep the monthly goals beside the calendar; one uncluttered row per product. */
.target-list{grid-template-columns:1fr;gap:8px;max-height:520px;overflow:auto;scrollbar-width:thin;padding:2px;min-width:0}
.target-board .target-card{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;width:100%;margin:0;padding:10px;border:1px solid #d5e5e0;border-inline-start:4px solid var(--accent);border-radius:8px;box-shadow:none;background:#fff;box-sizing:border-box;min-width:0;text-align:right}
.target-board .target-card.chosen{background:#edf7f3;box-shadow:inset 0 0 0 1px var(--accent)}
.goal-identity{display:grid;gap:4px;min-width:0}.goal-identity .target-name{font-size:14px;line-height:1.55;display:block;overflow-wrap:anywhere;white-space:normal}.goal-identity .target-meta{display:flex;flex-wrap:wrap;gap:6px;min-width:0;font-size:11px}
.goal-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 8px;min-width:0}
.goal-figure{display:flex;align-items:baseline;justify-content:space-between;gap:4px;min-width:0;border-radius:6px;padding:4px 6px;white-space:nowrap;line-height:1.4;background:#f4f8f6;font-variant-numeric:tabular-nums}
.goal-figure small{font-size:11px;color:#516c70;line-height:1.4}.goal-figure bdi{direction:ltr;unicode-bidi:isolate;font-size:13px;font-weight:700;color:#254f53;line-height:1.4}.goal-figure.primary-figure{background:#e8f1ef}.goal-figure.primary-figure bdi{font-size:15px}.goal-figure.remaining-figure{background:#dff1e8}.goal-figure.remaining-figure bdi{color:#17665b;font-weight:800}.goal-figure.secondary-figure{padding-block:3px;background:transparent}.goal-figure.secondary-figure bdi{font-size:12px;color:#527078}
.goal-legend{font-size:11px;color:#577276;line-height:1.5}.target-list>p{margin:0;padding:14px}
@media(max-width:1100px){.target-list{grid-template-columns:repeat(2,minmax(0,1fr));max-height:350px}.target-board .target-card{align-content:start}}
@media(max-width:700px){.target-list{grid-template-columns:1fr;max-height:330px}.target-board .target-card{padding:9px;gap:7px}.goal-identity .target-name{font-size:13px}.goal-figure small{font-size:11px}.goal-figure.primary-figure bdi{font-size:14px}}
@media(max-width:380px){.goal-metrics{gap:4px 5px}.goal-figure{padding-inline:4px;gap:3px}.goal-figure small{font-size:10px}.goal-figure bdi,.goal-figure.primary-figure bdi{font-size:12px}}
.special-picker{margin-block:14px;padding:12px;border:1px solid #d5e4d7;border-radius:12px;background:#f8fcf8;min-width:0}.special-picker .picker-top{margin-bottom:10px}.special-picker .picker-top h3{font-size:15px}.special-picker :deep(.combo){margin:0 0 8px}.special-form{display:grid;gap:8px}.special-form label{display:grid;gap:4px;font-size:13px}.special-form input,.special-form select{min-width:0;width:100%;height:auto;min-height:44px;box-sizing:border-box}.day-special{display:grid;gap:2px;color:#18533f;font-size:10px;overflow-wrap:anywhere;background:#e8f4e7;border-radius:5px;padding:3px}.day-special-list{padding:10px;margin-top:12px;border:1px solid #d6e7d4;border-radius:12px;background:#f7fbf6}.day-special-list h4{margin:0 0 7px}.special-row{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:9px 5px;border-bottom:1px solid #d9e8d7;flex-wrap:wrap}.special-row>div:first-child{min-width:0;flex:1}.special-row small{display:block;color:#567268;margin-top:4px}.day-special-list>small{display:block;color:#567268;margin-top:7px}.special-row .day-actions{justify-content:flex-end}@media(max-width:600px){.special-row{display:grid;grid-template-columns:1fr auto}.special-row .day-actions{grid-column:1/-1}.day-special{font-size:9px}}.board-title{padding:18px 20px;border-radius:16px;background:linear-gradient(125deg,#e4f5ee,#f5faf8);border:1px solid #d5e8e1;align-items:center;margin-bottom:16px}.board-intro h2{color:#174c42;font-size:clamp(1.35rem,3vw,1.8rem);margin:7px 0 2px}.board-intro p{color:#4b6c61;margin:4px 0}.target-link{display:inline-flex;align-items:center;justify-content:center;min-height:44px;background:#087b75;color:#fff;text-decoration:none;padding:8px 14px;border-radius:10px;font-weight:700;white-space:nowrap;box-sizing:border-box}.target-link:focus-visible,.special-manage:focus-visible{outline:2px solid #087b75;outline-offset:3px}.special-manage{display:inline-block;color:#087b75;font-weight:700;padding:8px 0}.selected-day{border-radius:16px;box-shadow:0 4px 16px #163c3410}.calendar-cell{transition:background .12s,border-color .12s}.calendar-cell.focused{box-shadow:inset 0 0 0 2px #087b75}.target-card{border-radius:12px}.board-kpis article{border-radius:14px}.day-production{margin-top:16px}@media(max-width:700px){.board-title{padding:14px;align-items:flex-start}.board-status{width:100%;flex-wrap:wrap}.target-link{flex:1;min-width:140px}.board-intro p{font-size:.85rem}}
.calendar-cell.recorded{background:#d9f4e1;border-color:#57b579}.calendar-cell.recorded.focused{box-shadow:inset 0 0 0 2px #16804a}.calendar-cell.recorded .day-number small{color:#17643e;font-weight:800}
.board-layout:not(.has-picker){grid-template-columns:minmax(0,1fr)}
.product-kind-list{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin:10px 0}.product-kind-list>strong{flex-basis:100%}.product-kind-list span{padding:7px 10px;border:1px solid #cfe7d7;border-radius:10px;background:#eff9f2;font-size:.8rem;color:#17643e}.product-kind-list span b{margin-inline-end:5px}
.retry-alert{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
</style>
