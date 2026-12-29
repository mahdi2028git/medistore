<script setup>
import {tehranToday} from '../shared/saba-survey.mjs'
import {monthDays} from '../shared/saba-period.mjs'
import {productionProductKind} from '../shared/saba-production-product-kind.mjs'
import SabaDashboardTrends from './SabaDashboardTrends.vue'
const props=defineProps({initial:{type:Object,default:null}})
const today=tehranToday(),month=ref(props.initial?.month??today.slice(0,7)),state=ref(props.initial),busy=ref(false),error=ref('')
const names=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:1}).format(v)
const stageTitle=s=>({cut:'برش ثبت‌شده',set:'ست نهایی',finished:'محصول تکی',intermediate:'محصول نیمه‌ساخته'}[s]??s)
const stageTone=s=>({cut:'blue',set:'violet',finished:'green'}[s]??'blue')
const stageIcon=s=>({cut:'✂',set:'▦',finished:'✓'}[s]??'•')
const stageKey=r=>r.stage+'|'+r.unit
const dashboardFamily=p=>p.stage==='cut'?productionProductKind({...p,stage:'other',code:'',name:String(p.name??'').replace(/برش/g,'')}) : productionProductKind(p)
const familyKey=r=>r.family+'|'+stageKey(r)
const plural={برش:'برش‌ها',ست:'ست‌ها',گان:'گان‌ها',شان:'شان‌ها',ملحفه:'ملحفه‌ها',روبالشی:'روبالشی‌ها',کیف:'کیف‌ها','لباس پارچه‌ای':'لباس‌های پارچه‌ای',کلاه:'کلاه‌ها',شلوار:'شلوارها','سایر محصولات':'سایر محصولات'}
const familyLabel=r=>(r.stage==='intermediate'?'نیمه‌ساخته · ':r.stage==='cut'?'برش · ':'')+(plural[r.family]??r.family)
function familyMetrics(workshops){const map=new Map();for(const w of workshops??[])for(const p of w.products??[]){if(!Number.isFinite(p.total)||p.total<0||!p.unit)continue;const family=dashboardFamily(p),k=familyKey({...p,family}),g=map.get(k)??{family,stage:p.stage,unit:p.unit,total:0,codes:new Set()};g.total+=p.total;g.codes.add(p.code);map.set(k,g)}return [...map.values()].map(({codes,...g})=>({...g,productCount:codes.size})).sort((a,b)=>(a.family==='برش'?-1:b.family==='برش'?1:a.family.localeCompare(b.family,'fa'))||a.stage.localeCompare(b.stage))}
const monthFamilies=computed(()=>familyMetrics(state.value?.workshops))
const allFamilies=computed(()=>familyMetrics(state.value?.overall?.workshops))
const topModels=computed(()=>(state.value?.workshops??[]).map(w=>{const groups=new Map();for(const p of w.products??[]){const key=stageKey(p),old=groups.get(key);if(!old||p.total>old.total)groups.set(key,p)}return {shop:w.shop,items:[...groups.values()].sort((a,b)=>a.stage.localeCompare(b.stage))}}))
const stageFamilies=rows=>['cut','intermediate','finished','set'].flatMap(stage=>{const items=rows.filter(r=>r.stage===stage);return items.length?[{stage,items}]:[]})
const monthFamilyStages=computed(()=>stageFamilies(monthFamilies.value)),allFamilyStages=computed(()=>stageFamilies(allFamilies.value))
const monthLabel=m=>names[Number(m.slice(-2))-1]+' '+fa(Number(m.slice(0,4)))
const months=computed(()=>{
 const y=today.slice(0,4),m=Number(today.slice(5,7))
 return [...new Set([month.value,...(state.value?.availableMonths??[]),...Array.from({length:m},(_,i)=>y+'/'+String(i+1).padStart(2,'0'))])].sort().reverse()
})
function metricRows(rows){
 const base=[{stage:'cut',unit:'عدد'},{stage:'set',unit:'ست'},{stage:'finished',unit:'عدد'}]
 const keys=new Set(base.map(stageKey))
 return [...base,...rows.filter(r=>!keys.has(stageKey(r)))].map(r=>({...r,...rows.find(d=>stageKey(d)===stageKey(r))}))
}
const metrics=computed(()=>metricRows(state.value?.overall?.rows??[]))
const monthMetrics=computed(()=>metricRows(state.value?.monthly?.rows??[]))
const productShop=ref('all'),productStage=ref('all'),productSearch=ref('')
const normalize=s=>String(s??'').normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).trim().toLowerCase()
const productGroups=computed(()=>{
 const q=normalize(productSearch.value),groups=new Map()
 for(const w of state.value?.workshops??[]){
  if(productShop.value!=='all'&&w.shop!==productShop.value)continue
  for(const p of w.products??[]){
   if(productStage.value!=='all'&&p.stage!==productStage.value)continue
   if(q&&!normalize(p.name+' '+p.code).includes(q))continue
   const family=dashboardFamily(p),key=familyKey({...p,family})
   if(!groups.has(key))groups.set(key,{family,stage:p.stage,unit:p.unit,items:[]})
   groups.get(key).items.push({...p,shop:w.shop})
  }
 }
 return [...groups.values()].map(g=>({...g,total:g.items.reduce((n,p)=>n+p.total,0),items:g.items.sort((a,b)=>b.total-a.total||String(a.code).localeCompare(String(b.code))),max:Math.max(1,...g.items.map(p=>p.total))})).sort((a,b)=>a.stage.localeCompare(b.stage)||a.unit.localeCompare(b.unit))
})
const overallDates=computed(()=>{
 const rows=state.value?.overall?.rows??[],first=state.value?.overall?.first??rows.map(r=>r.first).filter(Boolean).sort()[0],last=state.value?.overall?.last??rows.map(r=>r.last).filter(Boolean).sort().at(-1)
 return first&&last?first+' تا '+last:'بازه ثبت‌شده در دسترس نیست'
})
function shopTotal(w,r){return w.rows?.find(x=>stageKey(x)===stageKey(r))?.total??null}
function comparisonWidth(r,value){
 const max=Math.max(1,...(state.value?.overall?.workshops??[]).map(w=>shopTotal(w,r)??0))
 return value==null?'0%':Math.min(100,value/max*100)+'%'
}
async function load(){
 if(busy.value)return
 busy.value=true;error.value=''
 try{state.value=await $fetch('/api/planning/saba-dashboard-summary',{query:{month:month.value},cache:'no-store',retry:0})}
 catch{error.value='دریافت اطلاعات انجام نشد. ماه و دسترسی را بررسی کنید.'}finally{busy.value=false}
}
onMounted(()=>{if(!state.value)load()})
function scale(unit,value){
 const max=Math.max(1,...(state.value?.workshops??[]).flatMap(w=>w.rows.filter(r=>r.unit===unit).map(r=>r.maximum??0)))
 return Math.max(0,Math.min(100,(value??0)/max*100))+'%'
}
const progress=r=>r.target>0&&r.matchedActual!=null?Math.max(0,Math.min(100,r.matchedActual/r.target*100))+'%':'0%'
function daySlots(s){
 const lookup=new Map((s.days??[]).map(d=>[Number(d.date.slice(-2)),d.quantity])),n=monthDays(state.value.month.replace('/','-')),max=Math.max(1,...lookup.values())
 const availableDays=state.value.month===state.value.today.slice(0,7)?Number(state.value.today.slice(-2)):n
 return Array.from({length:Math.min(n,availableDays)},(_,i)=>{
  const day=i+1,quantity=lookup.get(day),show=day===1||day%5===0||day===availableDays
  return {day,quantity,show,height:quantity==null?'0%':Math.max(quantity===0?2:4,quantity/max*100)+'%'}
 })
}
useVisibleLiveRefresh(async()=>{await load();return !error.value},{enabled:()=>!busy.value,interval:120000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="capacity-overview" dir="rtl" aria-labelledby="capacity-graph-title">
  <header class="overview-hero"><div><p class="eyebrow"><span class="live-dot"></span> گزارش مدیریتی صبا</p><h2 id="capacity-graph-title">آمار تولید ماهانه</h2><p>تولید واقعی ثبت‌شده، به تفکیک گروه کالا و کارگاه.</p></div><a href="/production" class="calendar-link">تقویم تولید <span aria-hidden="true">‹</span></a></header>
  <header class="month-head"><div><p class="eyebrow dark">گزارش تفکیکی</p><h3>انتخاب ماه و عملکرد کارگاه‌ها</h3></div><form @submit.prevent="load"><label>ماه شمسی <select v-model="month" :disabled="busy" @change="load"><option v-for="m in months" :key="m" :value="m">{{monthLabel(m)}}</option></select></label></form></header>
  <p v-if="busy" role="status" class="notice-line">در حال دریافت اطلاعات…</p><p v-else-if="error" role="alert" class="warning">{{error}}</p>
  <template v-else-if="state"><p class="period">ماه {{monthLabel(state.month)}} · آخرین تاریخ بررسی {{state.today}}. روز بدون رسید به معنی تولید صفر نیست.</p>
   <div class="summary-label"><strong>آمار {{monthLabel(state.month)}}</strong><span>فرم‌ها و سپیدار، بدون شمارش دوباره</span></div>
   <div v-if="state.workshops.some(w=>w.productionPartial)" class="warning">بخشی از داده‌ها کامل یا منطبق نیست؛ مقادیر معتبر یک بار محاسبه شده‌اند.</div>
   <section v-for="stage in monthFamilyStages" :key="stage.stage" class="family-section"><h3>{{stageTitle(stage.stage)}}</h3><div class="overview-metrics">
    <article v-for="r in stage.items" :key="familyKey(r)" class="hero-metric" :class="stageTone(r.stage)"><div class="metric-heading"><span class="metric-symbol" aria-hidden="true">{{stageIcon(r.stage)}}</span><span>{{familyLabel(r)}}</span></div><div class="metric-number"><strong>{{fa(r.total)}}</strong><span>{{r.unit}}</span></div><small>{{fa(r.productCount)}} قلم کالا</small></article>
   </div></section>
   <section v-if="topModels.some(w=>w.items.length)" class="top-models" aria-labelledby="top-models-title"><h3 id="top-models-title">پرتولیدترین مدل‌های ماه</h3><div class="top-model-grid"><article v-for="w in topModels" :key="w.shop"><h4>کارگاه {{fa(Number(w.shop))}}</h4><div v-for="r in w.items" :key="stageKey(r)" class="top-model-row"><div><small>{{stageTitle(r.stage)}}</small><strong>{{r.name}}</strong></div><b>{{fa(r.total)}} {{r.unit==='عدد'?'تکی':r.unit}}</b></div></article></div></section>
   <section class="product-section" aria-labelledby="product-graph-title">
    <header class="product-head"><div><h3 id="product-graph-title">نمودار کالاهای ماه {{monthLabel(state.month)}}</h3><small>ثبت‌های تولید کارگاه و سپیدار، با تفکیک مرحله و واحد.</small></div>
     <div class="product-filters"><label>کارگاه<select v-model="productShop"><option value="all">همه کارگاه‌ها</option><option v-for="w in state.workshops" :key="w.shop" :value="w.shop">کارگاه {{fa(Number(w.shop))}}</option></select></label><label>مرحله<select v-model="productStage"><option value="all">همه مراحل</option><option value="cut">برش</option><option value="set">ست نهایی</option><option value="finished">محصول کامل</option><option value="intermediate">نیمه‌ساخته</option></select></label><label>جستجوی کالا<input v-model="productSearch" placeholder="نام یا کد کالا"></label></div>
    </header>
    <p v-if="!productGroups.length" class="empty-chart">تولید ثبت‌شده‌ای برای این فیلتر یافت نشد.</p>
    <div v-else class="product-chart-grid">
     <article v-for="g in productGroups" :key="familyKey(g)" class="product-group" :class="stageTone(g.stage)">
      <h4><span class="stage-icon" aria-hidden="true">{{stageIcon(g.stage)}}</span>{{familyLabel(g)}} <small>{{fa(g.total)}} {{g.unit}} · {{fa(g.items.length)}} ردیف</small></h4>
      <div class="product-scroll"><div v-for="p in g.items" :key="p.shop+'|'+p.code" class="product-bar-row">
       <div class="product-bar-label"><div><b>{{p.name}}</b><small>{{p.code}} · کارگاه {{fa(Number(p.shop))}} · {{fa(p.recordedDays)}} روز</small></div><strong>{{fa(p.total)}} <small>{{p.unit}}</small></strong></div>
       <div class="product-bar-track" role="img" :aria-label="p.name+' '+fa(p.total)+' '+p.unit"><span :style="{width:Math.max(p.total===0?0:1,p.total/g.max*100)+'%'}"></span></div>
      </div></div>
     </article>
    </div>
   </section>
   <details class="dashboard-detail"><summary>جزئیات ظرفیت و روند روزانه هر کارگاه</summary><div class="workshop-grid">
    <article v-for="w in state.workshops" :key="w.shop" class="workshop-card">
     <header class="workshop-title"><div><span class="workshop-badge">کارگاه {{fa(Number(w.shop))}}</span><h3>آمار گروه‌های کالا</h3></div><span class="workshop-marker" aria-hidden="true">▥</span></header>
     <div class="workshop-family-grid"><div v-for="g in familyMetrics([w])" :key="familyKey(g)" class="family-chip"><strong>{{familyLabel(g)}}</strong><b>{{fa(g.total)}} {{g.unit}}</b></div></div><p v-if="w.receiptState!=='available'" class="warning">اطلاعات رسیدها {{w.receiptState==='partial'?'ناقص است؛ فقط ثبت‌های معتبر محاسبه شده‌اند':'کامل در دسترس نیست'}}.</p>
     <div v-if="!w.stages?.length" class="empty-chart">رسید معتبر برش یا تولید نهایی در این ماه در دسترس نیست.</div>
     <div v-for="s in w.stages||[]" :key="stageKey(s)" class="stage-card" :class="stageTone(s.stage)">
      <div class="stage-heading"><div><span class="stage-icon" aria-hidden="true">{{stageIcon(s.stage)}}</span> {{stageTitle(s.stage)}}</div><strong>{{fa(s.total)}} <small>{{s.unit}}</small></strong></div>
      <div class="stage-kpis"><div><small>روز دارای رسید</small><b>{{fa(s.recordedDays)}}</b></div><div><small>میانگین روز ثبت‌شده</small><b>{{fa(s.total/s.recordedDays)}}</b></div><div><small>تنوع کالا</small><b>{{fa(s.productCount)}}</b></div></div>
      <div class="chart-label"><strong>روند روزانه رسیدهای انبار</strong><small>مقیاس مستقل برای {{s.unit}}</small></div>
      <div class="daily-chart" role="img" :aria-label="stageTitle(s.stage)+' کارگاه '+fa(Number(w.shop))+'؛ '+fa(s.total)+' '+s.unit">
       <div v-for="d in daySlots(s)" :key="d.day" class="day-column" :title="fa(d.day)+' روز ماه: '+(d.quantity==null?'فاقد رسید':fa(d.quantity)+' '+s.unit)">
        <div class="bar-slot"><span v-if="d.quantity!=null" class="daily-bar" :style="{height:d.height}" :class="{zero:d.quantity===0}"></span></div>
        <span class="day-number">{{d.show?fa(d.day):''}}</span>
       </div>
      </div>
      <details class="daily-details"><summary>مقادیر دقیق روزها</summary><div class="days-list"><span v-for="d in s.days" :key="d.date">{{d.date}} <b>{{fa(d.quantity)}} {{s.unit}}</b></span></div></details>
     </div>
     <div class="capacity-block"><h4>هدف و ظرفیت مشاهده‌شده</h4>
      <div v-for="r in w.rows" :key="r.unit" class="unit-card" :class="r.unit==='ست'?'violet':'green'">
       <h5>{{r.unit==='ست'?'محصولات ستی':'محصولات عددی'}}</h5>
       <div class="kpis"><div><small>تولید ماه</small><strong>{{fa(r.actual)}}</strong><small>{{fa(r.actualDays)}} روز ثبت‌شده</small></div><div><small>هدف ماه</small><strong>{{fa(r.target)}}</strong><small>{{fa(r.targetProducts)}} کالا دارای هدف</small></div></div>
       <div v-if="r.target!=null&&r.matchedActual!=null" class="target-progress"><label>تحقق هدف کالاهای منطبق <b>{{r.target>0?fa(r.matchedActual/r.target*100)+'٪':'—'}}</b></label><div v-if="r.target>0" class="track progress" role="img" :aria-label="'تحقق هدف '+fa(r.matchedActual/r.target*100)+' درصد'"><span :style="{width:progress(r)}"></span></div><small>{{fa(r.matchedActual)}} از {{fa(r.target)}} {{r.unit}}</small></div>
       <p v-else class="muted">هدف یا رسید منطبق موجود نیست.</p>
       <div v-if="r.minimum!=null&&r.maximum!=null" class="range" role="img" :aria-label="'حد پایین '+fa(r.minimum)+' و حد بالا '+fa(r.maximum)+' '+r.unit+' در روز'"><label>حد پایین روزانه <b>{{fa(r.minimum)}}</b></label><div class="track"><span :style="{width:scale(r.unit,r.minimum)}"></span></div><label>حد بالا روزانه <b>{{fa(r.maximum)}}</b></label><div class="track high"><span :style="{width:scale(r.unit,r.maximum)}"></span></div><small>{{fa(r.historyDays)}} بر اساس روزهای ثبت‌شده سه ماه قبل؛ تضمین ظرفیت نیست.</small></div><p v-else class="muted">سابقه کافی برای محاسبه بازه نداریم.</p>
      </div>
     </div>
    </article>
   </div></details>
  </template>
  <div v-if="state?.overall" class="all-panel all-bottom">
   <div class="summary-label"><strong>آمار کلی تمام دوره‌های ثبت‌شده</strong><span>{{overallDates}}</span></div>
   <div v-if="state.overall.productionPartial" class="warning" role="status">بخشی از داده‌ها ناقص است؛ فقط ثبت‌های معتبر محاسبه شده‌اند.</div>
   <section v-for="stage in allFamilyStages" :key="stage.stage" class="family-section"><h3>{{stageTitle(stage.stage)}}</h3><div class="overview-metrics">
    <article v-for="r in stage.items" :key="familyKey(r)" class="hero-metric" :class="stageTone(r.stage)"><div class="metric-heading"><span class="metric-symbol" aria-hidden="true">{{stageIcon(r.stage)}}</span><span>{{familyLabel(r)}}</span></div><div class="metric-number"><strong>{{fa(r.total)}}</strong><span>{{r.unit}}</span></div><small>{{fa(r.productCount)}} قلم کالا</small></article>
   </div></section>
   <div class="compare-panel"><h3>مقایسه کارگاه‌ها در کل دوره</h3><div class="compare-grid">
     <article v-for="r in metrics" :key="stageKey(r)" class="comparison-card" :class="stageTone(r.stage)">
      <h4>{{stageTitle(r.stage)}} <small>({{r.unit}})</small></h4>
      <div v-for="w in state.overall.workshops" :key="w.shop" class="compare-row">
       <div><span>کارگاه {{fa(Number(w.shop))}}</span><b>{{fa(shopTotal(w,r))}}</b></div>
       <div class="compare-track" :class="{unknown:shopTotal(w,r)==null}"><span :style="{width:comparisonWidth(r,shopTotal(w,r))}"></span></div>
      </div>
     </article>
   </div></div>
  </div>
  <details v-if="state&&!busy&&!error" class="dashboard-detail"><summary>نمودار فراز و فرود تولید</summary><SabaDashboardTrends :state="state"/></details>
 </section>
</template>
<style scoped>
.capacity-overview{--ink:#172e43;--border:#e0e7f0;--muted:#607186;color:var(--ink);background:#f5f8fc;border:1px solid var(--border);border-radius:24px;padding:clamp(12px,2vw,24px);margin:18px 0;min-width:0;font:inherit}.overview-hero{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;border-radius:20px;padding:clamp(16px,3vw,30px);color:#fff;background:radial-gradient(circle at 5% 0%,#29779b 0,transparent 55%),linear-gradient(130deg,#112c48,#194c6d 75%,#086c76);overflow:hidden}.eyebrow{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;margin:0 0 7px;letter-spacing:.02em;color:#d4edf1}.eyebrow.dark{color:#586e83}.live-dot{height:8px;width:8px;background:#67e7c2;border-radius:50%;box-shadow:0 0 0 4px #67e7c222}.overview-hero h2{margin:0;font-size:clamp(20px,3vw,31px);line-height:1.55}.overview-hero p:last-child{font-size:13px;margin:6px 0 0;color:#e3eef8;line-height:1.8}.calendar-link{color:white;background:#ffffff16;border:1px solid #ffffff58;border-radius:12px;padding:11px 15px;text-decoration:none;min-height:44px;display:inline-flex;align-items:center;gap:8px}.summary-label{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:16px 2px 10px}.summary-label strong{font-size:16px}.summary-label span{color:var(--muted);font-size:12px;direction:ltr}.overview-metrics,.compare-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:12px}.blue{--tone:#176ed0;--tone2:#58aafa;--wash:#eaf3ff}.violet{--tone:#7652cb;--tone2:#b596f7;--wash:#f3edff}.green{--tone:#128466;--tone2:#51ca9e;--wash:#e7f8f0}.hero-metric{background:linear-gradient(150deg,#fff 25%,var(--wash));border:1px solid var(--border);border-top:4px solid var(--tone);border-radius:16px;padding:14px;min-width:0;box-shadow:0 5px 16px #163a5a08}.metric-heading{display:flex;align-items:center;gap:9px;font-size:13px;font-weight:700;color:var(--tone)}.metric-symbol,.stage-icon{display:inline-grid;place-items:center;flex:none;width:36px;height:36px;border-radius:11px;background:var(--tone);color:white;font-size:20px}.metric-number{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;margin:8px 0}.metric-number strong{font-size:clamp(25px,3.8vw,39px);line-height:1.4;overflow-wrap:anywhere;letter-spacing:-.03em}.metric-number span{color:var(--muted);font-size:13px}.hero-metric small{color:var(--muted);font-size:12px}.compare-panel{margin-top:13px;padding:15px;background:#fff;border:1px solid var(--border);border-radius:17px}.compare-panel h3{margin:0 0 10px;font-size:15px}.comparison-card{min-width:0;padding:10px 12px;border-radius:12px;background:var(--wash)}.comparison-card h4{font-size:13px;margin:0 0 10px;color:var(--tone)}.comparison-card h4 small{font-weight:500}.compare-row{margin-top:7px}.compare-row>div:first-child{display:flex;justify-content:space-between;align-items:center;gap:5px;font-size:12px}.compare-track,.track{height:11px;border-radius:10px;background:#e1e9f1;overflow:hidden;margin:5px 0}.compare-track span,.track span,.daily-bar{display:block;height:100%;border-radius:10px;background:linear-gradient(90deg,var(--tone),var(--tone2))}.compare-track.unknown{background:repeating-linear-gradient(45deg,#e1e9f1,#e1e9f1 4px,#f6f8fb 4px,#f6f8fb 8px)}.month-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:11px;border-top:1px solid var(--border);padding-top:18px;margin-top:22px}.month-head h3{font-size:clamp(17px,2.4vw,23px);margin:0}.month-head form{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}.month-head label{font-size:12px;display:grid;gap:4px;color:var(--muted)}.month-head select,.month-head button{font:inherit;min-height:44px;border-radius:11px;padding:8px 12px}.month-head select{background:#fff;border:1px solid #c8d5e5;color:var(--ink)}.month-head button{background:#17598d;border:0;color:#fff}.month-head button:disabled,.month-head select:disabled{opacity:.6}.period,.notice-line{color:var(--muted);font-size:12px;margin:9px 0 13px;line-height:1.8}.workshop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.workshop-card{background:white;border:1px solid var(--border);border-radius:18px;padding:clamp(12px,1.8vw,19px);min-width:0;box-shadow:0 5px 16px #163a5a08}.workshop-title{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px}.workshop-badge{background:#e8f1ff;color:#185c9c;border-radius:20px;padding:4px 10px;font-size:12px;font-weight:700}.workshop-title h3{font-size:18px;margin:8px 0 0}.workshop-marker{font-size:30px;color:#4078ad}.stage-card{border:1px solid var(--border);border-radius:15px;padding:12px;margin:0 0 12px;background:linear-gradient(180deg,var(--wash),white 65%);min-width:0}.stage-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px}.stage-heading>div{display:flex;align-items:center;gap:7px;color:var(--tone);font-size:13px;font-weight:700}.stage-icon{width:28px;height:28px;font-size:17px;border-radius:8px}.stage-heading strong{font-size:clamp(19px,2.7vw,28px);overflow-wrap:anywhere}.stage-heading strong small{font-size:12px;font-weight:500;color:var(--muted)}.stage-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:12px 0}.stage-kpis>div{display:grid;gap:4px;background:#ffffffc9;border:1px solid #e6edf2;border-radius:10px;padding:7px;min-width:0}.stage-kpis small,.chart-label small{color:var(--muted);font-size:10px;line-height:1.6}.stage-kpis b{font-size:15px;overflow-wrap:anywhere}.chart-label{display:flex;justify-content:space-between;gap:5px;flex-wrap:wrap;font-size:12px;margin:10px 0 4px}.daily-chart{direction:rtl;display:flex;gap:2px;height:110px;padding:6px 0 0;overflow:hidden;background:repeating-linear-gradient(to top,transparent 0,transparent 24px,#e6edf3 25px,#e6edf3 26px);border-bottom:1px solid var(--border)}.day-column{flex:1;min-width:0;display:grid;grid-template-rows:minmax(0,1fr) 17px;gap:3px}.bar-slot{display:flex;flex-direction:column;justify-content:flex-end;min-height:0}.daily-bar{background:linear-gradient(0deg,var(--tone),var(--tone2));border-radius:3px 3px 0 0;min-width:2px;max-width:100%}.daily-bar.zero{min-height:2px}.day-number{font-size:9px;text-align:center;color:#718096;overflow:visible;white-space:nowrap;direction:ltr}.daily-details{font-size:12px;color:var(--muted);padding-top:8px}.daily-details summary{cursor:pointer;color:var(--tone);font-weight:650}.days-list{display:grid;gap:4px;max-height:160px;overflow:auto;margin-top:8px}.days-list>span{display:flex;justify-content:space-between;gap:5px;border-bottom:1px solid var(--border);padding:4px 0}.capacity-block{border-top:1px solid var(--border);padding-top:9px}.capacity-block h4{font-size:15px;margin:3px 0 10px}.unit-card{border:1px solid var(--border);border-radius:13px;padding:11px;margin:8px 0}.unit-card h5{font-size:13px;margin:0 0 8px;color:var(--tone)}.kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kpis>div{background:var(--wash);border-radius:10px;padding:9px;display:grid;gap:3px;min-width:0}.kpis strong{font-size:clamp(18px,2.5vw,25px);overflow-wrap:anywhere}.kpis small,.range small,.muted,.target-progress small{font-size:11px;color:var(--muted);line-height:1.8}.range label,.target-progress label{display:flex;justify-content:space-between;gap:5px;font-size:12px;padding-top:10px;flex-wrap:wrap}.track span{background:var(--tone2)}.track.high span,.track.progress span{background:var(--tone)}.warning{color:#8f4b10;background:#fff2de;border-radius:10px;padding:9px;margin:7px 0;font-size:12px;line-height:1.8}.empty-chart{border:1px dashed #cbd9e6;border-radius:12px;padding:15px;color:var(--muted);font-size:13px;line-height:1.8;margin-bottom:12px}.capacity-overview button:focus-visible,.capacity-overview select:focus-visible,.capacity-overview a:focus-visible,.capacity-overview summary:focus-visible{outline:2px solid #176ed0;outline-offset:3px}@media(max-width:850px){.workshop-grid{grid-template-columns:1fr}}@media(max-width:420px){.stage-kpis{gap:4px}.stage-kpis>div{padding:5px}.day-number{font-size:8px}.daily-chart{gap:1px}.month-head form{width:100%}.month-head label{flex:1}.month-head select{width:100%}}
.product-section{margin:18px 0;padding:15px;background:#fff;border:1px solid var(--border);border-radius:18px}.product-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px}.product-head h3{margin:0 0 5px;font-size:clamp(16px,2.1vw,21px)}.product-head small{color:var(--muted);font-size:12px}.product-filters{display:flex;gap:7px;flex-wrap:wrap;max-width:100%}.product-filters label{display:grid;gap:3px;font-size:11px;color:var(--muted);min-width:0}.product-filters select,.product-filters input{min-height:42px;width:100%;font:inherit;border:1px solid var(--border);background:#fff;border-radius:9px;padding:7px;color:var(--ink);box-sizing:border-box}.product-chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:10px}.product-group{min-width:0;padding:12px;border:1px solid var(--border);border-radius:13px;background:var(--wash)}.product-group h4{display:flex;align-items:center;gap:7px;flex-wrap:wrap;color:var(--tone);font-size:13px;margin:0 0 10px}.product-group h4 small{font-weight:500}.product-scroll{max-height:420px;overflow:auto;overscroll-behavior:contain}.product-bar-row{padding:9px 5px;border-bottom:1px solid #dce5ef}.product-bar-label{display:flex;justify-content:space-between;gap:8px;align-items:center}.product-bar-label>div{min-width:0;display:grid;gap:4px}.product-bar-label b{font-size:12px;line-height:1.75;overflow-wrap:anywhere}.product-bar-label small{font-size:10px;color:var(--muted);line-height:1.6}.product-bar-label strong{font-size:14px;white-space:nowrap;color:var(--tone)}.product-bar-track{height:9px;margin-top:8px;background:#e1e9f1;border-radius:9px;overflow:hidden}.product-bar-track span{height:100%;display:block;background:linear-gradient(90deg,var(--tone),var(--tone2));border-radius:9px}.all-bottom{border-top:1px solid var(--border);margin-top:22px;padding-top:6px}.product-filters input:focus-visible,.product-filters select:focus-visible{outline:2px solid #176ed0;outline-offset:3px}@media(max-width:420px){.product-filters{width:100%;display:grid;grid-template-columns:1fr 1fr}.product-filters label:last-child{grid-column:1/-1}.product-section{padding:10px}}
.workshop-family-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:7px;margin:12px 0}.family-chip{display:grid;gap:4px;padding:10px;background:#eff8f5;border:1px solid #d6e8df;border-radius:10px;font-size:12px;color:#245a47}.family-chip b{font-size:17px}
.family-section{margin:12px 0 18px}.family-section h3{margin:0 0 8px;font-size:15px;color:#234957}

.top-models{margin:18px 0;padding:14px;background:white;border:1px solid var(--border);border-radius:16px}.top-models h3{margin:0 0 12px;font-size:1.04rem}.top-model-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.top-model-grid article{min-width:0;background:#f4faf7;border:1px solid #d6e8df;border-radius:12px;padding:10px}.top-model-grid h4{margin:0 0 7px;font-size:.95rem;color:#176b56}.top-model-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid #d9eae2}.top-model-row>div{display:grid;gap:3px;min-width:0}.top-model-row small{color:#60786e;font-size:.72rem}.top-model-row strong{font-size:.82rem;line-height:1.6;overflow-wrap:anywhere}.top-model-row b{font-size:.88rem;color:#176b56;white-space:nowrap}.dashboard-detail{margin:16px 0}.dashboard-detail>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;padding:8px 12px;background:#fff;border:1px solid var(--border);border-radius:11px;color:#245a47;font-size:.9rem;font-weight:700}.dashboard-detail[open]>summary{margin-bottom:10px;background:#e8f4ef}
@media(max-width:600px){.top-model-grid{grid-template-columns:minmax(0,1fr)}.overview-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.hero-metric{padding:9px}.metric-heading{gap:4px;line-height:1.5}.metric-symbol{width:26px;height:26px;font-size:15px}.metric-number strong{font-size:clamp(20px,5vw,27px)}.metric-heading span:last-child{min-width:0;overflow-wrap:anywhere}.hero-metric small{font-size:10px}}
</style>
