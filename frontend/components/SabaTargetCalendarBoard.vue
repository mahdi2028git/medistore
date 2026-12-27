<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {advisoryTargetSchedule} from '../shared/saba-drape-priority.mjs'
import {targetGrid,targetBalance,targetKey,assignmentKey,totalsByUnit,changeTargetAssignment} from '../shared/saba-target-calendar.mjs'
import {normalizeProductName} from '../shared/product-name-search.mjs'
const props=defineProps({month:String,shop:String})
const emit=defineEmits(['loaded','dirty'])
const state=ref(null),rows=ref([]),busy=ref(false),saving=ref(false),error=ref(''),notice=ref(''),query=ref(''),selected=ref(''),quantity=ref(null),date=ref(''),editing=ref(null),drag=ref(null),hover=ref(''),expanded=ref('')
let epoch=0
const fa=n=>n==null?'—':new Intl.NumberFormat('fa-IR').format(n)
const weekdays=['ش','ی','د','س','چ','پ','ج'],weekdayNames=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه']
const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const period=computed(()=>monthNames[Number(props.month?.slice(-2))-1]+' '+fa(Number(props.month?.slice(0,4))))
const dirty=computed(()=>!!state.value&&JSON.stringify(state.value.rows)!==JSON.stringify(rows.value))
watch(dirty,v=>emit('dirty',v))
const canManage=computed(()=>state.value?.canManage===true)
const targets=computed(()=>state.value?.targets??[])
const chosen=computed(()=>targets.value.find(t=>targetKey(t)===selected.value))
const balance=t=>targetBalance(t,rows.value,state.value.today)
const targetList=computed(()=>{const q=normalizeProductName(query.value);return targets.value.filter(t=>!q||normalizeProductName(t.name+' '+t.code).includes(q)).map(t=>({...t,...balance(t)}))})
const selectedBalance=computed(()=>chosen.value?balance(chosen.value):null)
const maxQuantity=computed(()=>chosen.value?(selectedBalance.value?.unallocated??0)+(editing.value?.quantity??0):0)
const validQuantity=computed(()=>Number.isSafeInteger(quantity.value)&&quantity.value>0&&quantity.value<=maxQuantity.value)
const days=computed(()=>state.value?targetGrid(props.month,state.value.closed,state.value.today):[])
const openDays=computed(()=>days.value.filter(d=>d.open))
const activeDay=computed(()=>date.value||expanded.value)
const dayRows=d=>rows.value.filter(r=>r.date===d)
const rowName=r=>targets.value.find(t=>targetKey(t)===targetKey(r))?.name||r.code+' · هدف تغییر کرده'
const dayTotals=d=>totalsByUnit(dayRows(d))
const advisory=computed(()=>state.value?advisoryTargetSchedule({rows:targets.value.length?targets.value:state.value.proposedTargets??[],days:days.value.filter(d=>d.working).map(d=>d.date),today:state.value.today,month:props.month,shop:props.shop,evidence:state.value.drapeEvidence,assignedRows:rows.value}):null)
const suggestRows=d=>(advisory.value?.rows??[]).flatMap(r=>{const x=r.byDay.find(v=>v.date===d);return x?.qty>0&&!x.assigned?[{code:r.code,name:r.name,unit:r.unit,quantity:x.qty,planningOnly:r.planningOnly,priority:r.priority,provisional:r.provisional}]:[]})
const suggestTotals=d=>totalsByUnit(suggestRows(d))
const drapeDay=d=>advisory.value?.drape?.daily.find(x=>x.date===d)
function chooseProposal(r){const t=targets.value.find(x=>targetKey(x)===targetKey(r));if(!t||!canManage.value||!activeDay.value)return;selectTarget(t);date.value=activeDay.value;quantity.value=Math.min(r.quantity,maxQuantity.value)}
const stats=computed(()=>['عدد','ست'].map(unit=>{
 const ts=targets.value.filter(t=>t.unit===unit),bs=ts.map(balance)
 return {unit,goal:ts.reduce((n,t)=>n+t.quantity,0),actual:ts.some(t=>t.actual!=null)?ts.reduce((n,t)=>n+(t.actual??0),0):null,assigned:bs.reduce((n,b)=>n+b.assigned,0),remaining:bs.reduce((n,b)=>n+b.unallocated,0),over:bs.reduce((n,b)=>n+b.overAllocated,0)}
}).filter(t=>t.goal||t.assigned))
const invalidUpcoming=computed(()=>rows.value.filter(r=>r.date>=state.value?.today&&(!targets.value.some(t=>targetKey(t)===targetKey(r))||!openDays.value.some(d=>d.date===r.date))))
const tone=code=>['tone-sea','tone-indigo','tone-sand','tone-plum'][Number(code.slice(1,3))%4]
function resetSelection(){selected.value='';quantity.value=null;date.value='';editing.value=null;drag.value=null;hover.value='';expanded.value=''}
async function load(force=false){
 if(dirty.value&&!force&&!confirm('تغییرات ذخیره نشده کنار گذاشته شود؟'))return
 const id=++epoch;busy.value=true;error.value='';notice.value=''
 try{
  const data=await $fetch('/api/planning/saba-target-calendar',{query:{month:props.month,workshop:props.shop},cache:'no-store',retry:0})
  if(id!==epoch)return
  if(data.month!==props.month||data.shop!==props.shop||!Array.isArray(data.rows)||!Array.isArray(data.targets))throw Error('scope')
  state.value=data;rows.value=data.rows.map(r=>({...r}));resetSelection();emit('loaded',data)
 }catch{if(id===epoch)error.value='دریافت برنامه ممکن نشد. دوباره تلاش کنید.'}
 finally{if(id===epoch)busy.value=false}
}
onMounted(()=>load(true));watch(()=>[props.month,props.shop],()=>{state.value=null;rows.value=[];load(true)})
function selectTarget(t){selected.value=targetKey(t);quantity.value=null;editing.value=null;notice.value='';error.value='';if(!date.value||!openDays.value.some(d=>d.date===date.value))date.value=openDays.value[0]?.date||''}
function selectDay(d){expanded.value=d.date;if(d.open&&canManage.value)date.value=d.date}
function change(from,to,n){
 if(!canManage.value||saving.value)return
 try{
  rows.value=changeTargetAssignment(rows.value,{from,to,quantity:n},targets.value,props.month,state.value.closed,state.value.today)
  notice.value='پیش‌نویس به‌روز شد؛ برای نگهداری، ذخیره برنامه را بزنید.';error.value='';editing.value=null;quantity.value=null
 }catch(e){error.value=e.message}
}
function place(d=date.value){
 if(!chosen.value||!validQuantity.value||!d){error.value='کالا، روز کاری و تعداد معتبر را انتخاب کنید.';return}
 const from=editing.value,to={code:chosen.value.code,unit:chosen.value.unit,date:d};change(from,to,quantity.value);expanded.value=d
}
function edit(r){if(!canManage.value||r.date<state.value.today)return
 const t=targets.value.find(t=>targetKey(t)===targetKey(r));if(!t){error.value='این هدف دیگر موجود نیست؛ این برنامه را حذف کنید.';return}
 selectTarget(t);editing.value={...r};date.value=r.date;quantity.value=r.quantity;expanded.value=r.date
}
function remove(r){if(r.date<state.value.today)return;change(r,null,null)}
function dragStart(event,t,from=null){
 if(!canManage.value||saving.value)return event.preventDefault()
 if(from){drag.value={from,code:from.code,unit:from.unit,quantity:from.quantity}}
 else {if(selected.value!==targetKey(t)||!validQuantity.value){event.preventDefault();error.value='ابتدا همین کالا و تعداد آن را انتخاب کنید.';return}drag.value={from:editing.value,code:t.code,unit:t.unit,quantity:quantity.value}}
 event.dataTransfer?.setData('text/plain','saba-target-assignment');if(event.dataTransfer)event.dataTransfer.effectAllowed=from?'move':'copy'
}
function dragOver(event,d){if(!drag.value||!d.open||!canManage.value)return;event.preventDefault();hover.value=d.date;if(event.dataTransfer)event.dataTransfer.dropEffect=drag.value.from?'move':'copy'}
function drop(event,d){if(!drag.value||!d.open||!canManage.value)return;event.preventDefault();const p=drag.value;change(p.from,{code:p.code,unit:p.unit,date:d.date},p.quantity);expanded.value=d.date;drag.value=null;hover.value=''}
async function save(){
 if(!canManage.value||(!dirty.value&&!state.value?.stale)||saving.value)return
 saving.value=true;error.value='';notice.value=''
 try{
  const result=await $fetch('/api/planning/saba-target-calendar',{method:'PUT',query:{month:props.month,workshop:props.shop},body:{revision:state.value.revision,targetRevision:state.value.targetRevision,closureRevision:state.value.closureRevision,rows:rows.value},retry:0})
  if(result.month!==props.month||result.shop!==props.shop||!Array.isArray(result.rows))throw Error('scope')
  state.value=result;rows.value=result.rows.map(r=>({...r}));emit('loaded',result);notice.value='برنامه ذخیره شد؛ این برنامه ثبت تولید واقعی نیست.'
 }catch(e){error.value=e?.statusCode===409?'هدف یا برنامه توسط شخص دیگری تغییر کرده است. ابتدا اطلاعات را تازه کنید؛ پیش‌نویس فعلی هنوز اینجاست.':e?.statusCode===400?'تعداد، هدف یا روز کاری را بررسی کنید؛ برنامه ذخیره نشد.':'ذخیره ممکن نشد؛ پیش‌نویس محفوظ است.'}
 finally{saving.value=false}
}
</script>
<template>
 <section class="target-board" dir="rtl" aria-label="چیدن برنامه تولید">
  <header class="board-title"><div><small>برنامه تولید · کارگاه {{fa(Number(shop))}}</small><h2>چیدن برنامه {{period}}</h2><p>هدف را انتخاب کنید، تعداد را وارد کنید و روی یک روز کاری بکشید یا تاریخ را انتخاب کنید.</p></div><div class="board-status"><span :class="{draft:dirty}">{{dirty?'پیش‌نویس ذخیره‌نشده':state?.revision?'برنامه ذخیره‌شده':'بدون تخصیص'}}</span><button type="button" class="quiet" :disabled="busy||saving" @click="load()">به‌روزرسانی</button></div></header>
  <p v-if="busy" role="status">در حال دریافت هدف‌ها…</p>
  <p v-if="error" class="alert" role="alert">{{error}}</p><p v-if="notice" class="notice" role="status">{{notice}}</p>
  <template v-if="state&&!busy">
   <p v-if="!canManage" class="notice">برنامه ذخیره‌شده کارگاه؛ فقط مشاهده.</p>
   <p v-if="state.stale||invalidUpcoming.length||stats.some(s=>s.over)" class="alert">هدف یا روزهای کاری تغییر کرده‌اند؛ قبل از ذخیره، تخصیص‌های ناسازگار را اصلاح کنید. چیزی خودکار حذف نشده است.</p>
   <p v-if="state.receiptIssue" class="notice">بخشی از ثبت‌های تولید در دسترس نیست؛ مقدار واقعی ممکن است بیشتر باشد.</p><p v-if="state.proposedTargets?.length" class="notice">هدف ذخیره‌شده برای این ماه نداریم؛ برنامه پیشنهادی از سابقه همان کالا در ماه‌های قبل نمایش داده می‌شود و هنوز قابل تخصیص نیست.</p><p v-if="advisory?.drape" class="small-note">اولویت شان: {{fa(advisory.drape.evidence.daily)}} عدد در روز از {{fa(advisory.drape.evidence.days)}} روز کاری ثبت‌شده {{advisory.drape.evidence.month}} · تا پایان دهه اول {{fa(advisory.drape.firstDecade)}} · پس از آن {{fa(advisory.drape.spill)}}. کارهای دیگر موازی‌اند؛ ظرفیت مشترک تأیید نشده است.</p><p v-if="advisory?.conflict" class="alert">برخی تخصیص‌های دستی از مانده یا برآورد ظرفیت بیشترند؛ پیشنهاد اضافی برای آن‌ها لحاظ نشده است.</p><p v-if="state.catalogIssue" class="notice">وضعیت فعال کالاها در دسترس نیست؛ تخصیص‌ها فقط برنامه‌ای هستند.</p>
   <p v-if="!targets.length" class="notice">هنوز هدف ماهانه‌ای برای این کارگاه ذخیره نشده است.</p>
   <div class="board-kpis"><article v-for="s in stats" :key="s.unit"><div class="kpi-top"><b>{{s.unit}}</b><span>هدف {{fa(s.goal)}}</span></div><div class="kpi-track" aria-hidden="true"><i :style="{width:Math.min(100,(s.assigned+(s.actual??0))*100/Math.max(1,s.goal))+'%'}"></i></div><div class="kpi-values"><span>تولید ثبت‌شده <b>{{s.actual===null?'نامشخص':fa(s.actual)}}</b></span><span>تخصیص <b>{{fa(s.assigned)}}</b></span><span>مانده قابل تخصیص <b>{{fa(s.remaining)}}</b></span></div></article></div>
   <p class="small-note">مانده، سقف تقریبی بر اساس رسیدها و گزارش‌های نهایی تأییدشده موجود است؛ نبود گزارش به معنی تولید صفر نیست. ظرفیت مشترک کارگاه تأیید نشده است.</p>
   <div class="board-layout">
    <aside v-if="canManage&&targets.length" class="target-picker">
      <div class="picker-top"><h3>هدف‌های ماه</h3><span>{{fa(targets.length)}} قلم</span></div>
      <input v-model="query" type="search" aria-label="جستجوی هدف ماهانه" placeholder="نام یا کد کالا">
      <div class="target-list"><button v-for="t in targetList" :key="targetKey(t)" type="button" class="target-card" :class="[tone(t.code),{chosen:targetKey(t)===selected}]" :aria-pressed="targetKey(t)===selected" :draggable="targetKey(t)===selected&&validQuantity&&!saving" @dragstart="dragStart($event,t)" @dragend="drag=null;hover=''" @click="selectTarget(t)">
        <span>{{t.name}}</span><small>{{t.code}} · {{t.unit}}</small><small v-if="t.planningOnly" class="advisory">فقط هدف برنامه‌ای</small><span class="target-metrics"><span>هدف {{fa(t.quantity)}}</span><span>مانده {{fa(t.unallocated)}}</span></span>
      </button><p v-if="!targetList.length">کالایی یافت نشد.</p></div>
      <div v-if="chosen" class="picker-form">
       <strong>{{editing?'ویرایش تخصیص':'تخصیص جدید'}} · {{chosen.name}}</strong>
       <small>تولید ثبت‌شده: {{chosen.actual===null?'نامشخص':fa(chosen.actual)}} · سقف قابل ورود {{fa(maxQuantity)}} {{chosen.unit}}</small>
       <label>تعداد<input v-model.number="quantity" type="number" inputmode="numeric" min="1" :max="maxQuantity" step="1"></label>
       <label>روز کاری<select v-model="date"><option value="">انتخاب تاریخ</option><option v-for="d in openDays" :key="d.date" :value="d.date">{{fa(d.n)}} {{period}}</option></select></label>
       <button type="button" class="primary" :disabled="!validQuantity||!date||saving" @click="place()">{{editing?'تغییر تخصیص':'قرار دادن در تقویم'}}</button>
       <button v-if="editing" type="button" class="quiet" @click="editing=null;quantity=null">لغو ویرایش</button>
       <small v-if="validQuantity" class="drag-hint">یا کارت انتخاب‌شده را روی روز بکشید.</small>
      </div>
    </aside>
    <div class="board-calendar">
      <div class="calendar-head"><span v-for="(w,i) in weekdays" :key="w" :aria-label="weekdayNames[i]">{{w}}</span></div>
      <div class="calendar-grid">
       <template v-for="d in days" :key="d.key">
        <div v-if="d.blank" class="calendar-cell empty" aria-hidden="true"></div>
        <div v-else class="calendar-cell" :class="{closed:!d.working,past:d.past,today:d.today,focused:activeDay===d.date,drop:hover===d.date}" @dragover="dragOver($event,d)" @dragleave="hover=''" @drop="drop($event,d)">
         <button type="button" class="day-number" :aria-label="d.date+(d.open?' روز کاری':d.working?' روز گذشته':' تعطیل')" :aria-pressed="activeDay===d.date" @click="selectDay(d)"><b>{{fa(d.n)}}</b><small>{{d.today?'امروز':!d.working?'تعطیل':''}}</small></button>
         <div v-if="dayTotals(d.date).length" class="day-totals"><span v-for="t in dayTotals(d.date)" :key="t.unit">{{fa(t.quantity)}} {{t.unit}}</span></div><div v-if="d.open&&suggestTotals(d.date).length" class="day-proposal"><small>پیشنهاد</small><span v-for="t in suggestTotals(d.date)" :key="t.unit">{{fa(t.quantity)}} {{t.unit}}</span></div><div v-if="d.open&&drapeDay(d.date)?.qty" class="drape-bar" :class="{over:drapeDay(d.date).qty>advisory.drape.evidence.daily}" :title="'شان '+fa(drapeDay(d.date).qty)+' از '+fa(advisory.drape.evidence.daily)+' عدد'"><small>شان {{fa(drapeDay(d.date).qty)}} / {{fa(advisory.drape.evidence.daily)}}</small><i><b :style="{width:Math.min(100,drapeDay(d.date).qty*100/advisory.drape.evidence.daily)+'%'}"/></i></div>
         <div class="day-chips"><button v-for="r in dayRows(d.date).slice(0,3)" :key="assignmentKey(r)" type="button" class="assignment-chip" :class="tone(r.code)" :draggable="canManage&&!d.past&&!saving" :title="rowName(r)+' · '+fa(r.quantity)+' '+r.unit" @click="selectDay(d);edit(r)" @dragstart="dragStart($event,null,r)" @dragend="drag=null;hover=''"><span>{{rowName(r)}}</span><b>{{fa(r.quantity)}}</b></button></div>
         <button v-if="dayRows(d.date).length>3" type="button" class="more" @click="selectDay(d)">+{{fa(dayRows(d.date).length-3)}}</button>
        </div>
       </template>
      </div>
      <section v-if="activeDay" class="selected-day"><h3>تخصیص‌های {{activeDay.replace(/[0-9]/g,x=>'۰۱۲۳۴۵۶۷۸۹'[+x])}}</h3><p v-if="!dayRows(activeDay).length&&!suggestRows(activeDay).length">برنامه‌ای برای این روز تعیین نشده است.</p>
       <div v-for="r in dayRows(activeDay)" :key="assignmentKey(r)" class="day-detail" :class="tone(r.code)"><span>{{rowName(r)}} <b>{{fa(r.quantity)}} {{r.unit}}</b></span><div v-if="canManage&&r.date>=state.today"><button type="button" class="quiet" @click="edit(r)">ویرایش / انتقال</button><button type="button" class="quiet danger" @click="remove(r)">حذف</button></div></div><template v-if="suggestRows(activeDay).length"><h4>پیشنهادهای ذخیره‌نشده</h4><div v-for="r in suggestRows(activeDay)" :key="targetKey(r)" class="day-detail proposal-detail"><span>{{r.name}} <b>{{fa(r.quantity)}} {{r.unit}}</b><small>{{r.planningOnly?'هدف برنامه‌ای':r.priority?'اولویت شان':'پیشنهاد'}}</small></span><button v-if="canManage&&!r.provisional" type="button" class="quiet" @click="chooseProposal(r)">انتخاب</button></div></template>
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
</style>
