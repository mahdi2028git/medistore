<script setup>
import {tehranToday} from '../shared/saba-survey.mjs'
const props=defineProps({initial:{type:Object,default:null}})
const month=ref(props.initial?.month??tehranToday().slice(0,7)),state=ref(props.initial),busy=ref(false),error=ref('')
const fa=v=>v==null?'ثبت نشده':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:1}).format(v)
async function load(){
 busy.value=true;error.value='';state.value=null
 try{state.value=await $fetch('/api/planning/saba-dashboard-summary',{query:{month:month.value},cache:'no-store',retry:0})}
 catch{error.value='دریافت اطلاعات انجام نشد. ماه و دسترسی را بررسی کنید.'}finally{busy.value=false}
}
onMounted(()=>{if(!state.value)load()})
function scale(unit,value){
 const max=Math.max(1,...(state.value?.workshops??[]).flatMap(w=>w.rows.filter(r=>r.unit===unit).map(r=>r.maximum??0)))
 return Math.max(0,Math.min(100,(value??0)/max*100))+'%'
}
const progress=r=>r.target>0&&r.matchedActual!=null?Math.min(100,r.matchedActual/r.target*100)+'%':'0%'
</script>
<template>
 <section class="capacity-overview" dir="rtl" aria-labelledby="capacity-graph-title">
  <header class="capacity-top"><div><p>گزارش مدیریتی صبا</p><h2 id="capacity-graph-title">ظرفیت تولید کارگاه‌ها</h2><small>مقایسهٔ جداگانهٔ کالاهای نهایی (ست و عدد)</small></div><form @submit.prevent="load"><label>ماه شمسی <input v-model.trim="month" dir="ltr" pattern="14[0-9]{2}/(0[1-9]|1[0-2])" maxlength="7" required></label><button :disabled="busy">نمایش</button></form></header>
  <p v-if="busy" role="status">در حال دریافت اطلاعات…</p><p v-else-if="error" role="alert">{{error}}</p>
  <template v-else-if="state"><p class="period">عملکرد {{state.month}} تا {{state.today}}؛ ظرفیت روزانه از رسیدهای روزهای کاری سه ماه قبل. این بازه ظرفیت اسمی یا تضمین تولید نیست.</p>
  <div class="workshop-grid"><article v-for="w in state.workshops" :key="w.shop" class="workshop-card">
   <h3>کارگاه {{fa(Number(w.shop))}}</h3>
   <p v-if="w.receiptState!=='available'" class="warning">اطلاعات رسیدها {{w.receiptState==='partial'?'ناقص است؛ اعداد فقط برای ثبت‌های معتبرند':'کامل در دسترس نیست'}}.</p>
   <div v-for="r in w.rows" :key="r.unit" class="unit-card"><h4>{{r.unit==='ست'?'محصولات ستی':'محصولات عددی'}}</h4><div class="kpis"><div><small>تولید ثبت‌شدهٔ ماه</small><strong>{{fa(r.actual)}}</strong><small>{{fa(r.actualDays)}} روز ثبت‌شده</small></div><div><small>هدف دستی ماه</small><strong>{{fa(r.target)}}</strong><small>{{fa(r.targetProducts)}} کالا دارای هدف</small></div></div>
    <div v-if="r.minimum!=null&&r.maximum!=null" class="range" role="img" :aria-label="'میانگین پایین '+fa(r.minimum)+' و میانگین بالا '+fa(r.maximum)+' '+r.unit+' در روز'"><label>حد پایین روزانه <b>{{fa(r.minimum)}} {{r.unit}}</b></label><div class="track"><span :style="{width:scale(r.unit,r.minimum)}"></span></div><label>حد بالا روزانه <b>{{fa(r.maximum)}} {{r.unit}}</b></label><div class="track high"><span :style="{width:scale(r.unit,r.maximum)}"></span></div><small>{{fa(r.historyDays)}} روز مشاهده‌شده؛ مقیاس مشترک فقط برای واحد یکسان</small></div>
    <p v-else class="muted">دادهٔ تاریخی کافی برای محاسبهٔ بازه نیست.</p>
    <div v-if="r.target!=null&&r.matchedActual!=null"><label class="progress-label">عملکرد کالاهای دارای هدف: {{fa(r.matchedActual)}} از {{fa(r.target)}} {{r.unit}}</label><div v-if="r.target>0" class="track progress" role="img" :aria-label="'تحقق هدف '+fa(r.matchedActual/r.target*100)+' درصد'"><span :style="{width:progress(r)}"></span></div></div><p v-else class="muted">مقایسهٔ عملکرد با هدف به ثبت هدف و رسید همان کالاها نیاز دارد.</p>
   </div>
  </article></div></template>
 </section>
</template>
<style scoped>
.capacity-overview{--ink:#163a4a;--border:#dce8e7;background:#f8fbfa;color:var(--ink);border:1px solid var(--border);border-radius:18px;padding:clamp(12px,2vw,24px);margin:18px 0}.capacity-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.capacity-top h2{margin:0;font-size:clamp(18px,2.4vw,25px)}.capacity-top p,.period{color:#496d76;font-size:13px;margin:6px 0;line-height:1.9}.capacity-top form{display:flex;align-items:flex-end;gap:7px;flex-wrap:wrap}.capacity-top label{display:grid;gap:4px;font-size:13px}.capacity-top input{max-width:130px;min-height:44px;font:inherit;border:1px solid #c6d9d8;border-radius:9px;padding:6px 9px}.capacity-top button{min-height:44px;background:#087b75;color:#fff;border:0;border-radius:9px;padding:9px 16px}.workshop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.workshop-card{border:1px solid var(--border);border-radius:15px;padding:14px;background:white;min-width:0}.workshop-card h3{margin:0 0 12px}.unit-card{border-top:1px solid var(--border);padding:10px 0}.unit-card h4{margin:5px 0;color:#315b62}.kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kpis>div{background:#edf6f3;border-radius:10px;padding:10px;display:grid;gap:3px;min-width:0}.kpis strong{font-size:clamp(18px,2vw,24px);overflow-wrap:anywhere}.kpis small,.range small,.muted{font-size:12px;color:#496d76}.range label,.progress-label{display:flex;justify-content:space-between;gap:5px;font-size:12px;padding-top:10px;flex-wrap:wrap}.track{height:12px;background:#dcebea;border-radius:10px;overflow:hidden;margin:5px 0}.track span{display:block;height:100%;background:#76b8b2;border-radius:10px}.track.high span,.track.progress span{background:#087b75}.warning{color:#8b4e14;font-size:12px}@media(max-width:850px){.workshop-grid{grid-template-columns:1fr}}
</style>
