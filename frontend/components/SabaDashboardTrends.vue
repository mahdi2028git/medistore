<script setup>
import {alignTrendMonths} from '../shared/saba-dashboard-trends.mjs'
const props=defineProps({state:{type:Object,required:true}})
const shop=ref('all'),kind=ref('all'),period=ref('daily'),selected=ref({})
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(v)
const stageTitle=s=>({cut:'برش',set:'ست نهایی',finished:'محصول نهایی'}[s]??s)
const stageTone=s=>({cut:'blue',set:'purple',finished:'teal'}[s]??'blue')
const key=s=>s.stage+'|'+s.unit
const choices=computed(()=>[...new Map((props.state.workshops??[]).flatMap(w=>(w.trend??[]).map(s=>[key(s),{key:key(s),label:stageTitle(s.stage)+' · '+s.unit}]))).values()])
watch(choices,list=>{if(kind.value!=='all'&&!list.some(c=>c.key===kind.value))kind.value='all'})
watch([shop,kind,period,()=>props.state.month],()=>{selected.value={}})
const cards=computed(()=>(props.state.workshops??[]).filter(w=>shop.value==='all'||w.shop===shop.value).map(w=>({...w,series:(w.trend??[]).filter(s=>kind.value==='all'||key(s)===kind.value)})))
const chartRows=s=>period.value==='daily'?s.daily:alignTrendMonths(s.monthly,props.state.availableMonths??[],props.state.today)
const extremes=s=>period.value==='daily'?s.dailyExtremes:s.monthlyExtremes
const max=s=>Math.max(1,...chartRows(s).map(d=>d.quantity??0))
const height=(s,d)=>d.quantity==null?'0%':Math.max(d.quantity===0?2:4,100*d.quantity/max(s))+'%'
const isHigh=(s,d)=>extremes(s).high?.periods.includes(d.period)
const isLow=(s,d)=>extremes(s).low?.periods.includes(d.period)
const cardKey=(w,s)=>w.shop+'|'+key(s)
const detail=(w,s)=>chartRows(s).find(d=>d.period===selected.value[cardKey(w,s)])??chartRows(s).find(d=>isHigh(s,d))??chartRows(s).find(d=>d.quantity!=null)??null
const pick=(w,s,d)=>selected.value={...selected.value,[cardKey(w,s)]:d.period}
const periodLabel=d=>period.value==='daily'?fa(Number(d.period.slice(-2))):d.period.slice(0,7)
</script>
<template>
 <section class="trend-shell" dir="rtl" aria-labelledby="trend-title">
  <header class="trend-hero"><div><small>پایش عملکرد واقعی</small><h2 id="trend-title">فراز و فرود تولید کارگاه‌ها</h2><p>مقایسه روند رسیدهای ثبت‌شده، به تفکیک کارگاه، مرحله و واحد؛ نه جمع مراحل متفاوت. مقیاس هر نمودار مستقل است.</p></div><span class="hero-icon" aria-hidden="true">▥</span></header>
  <div class="trend-controls">
   <label>کارگاه<select v-model="shop"><option value="all">همه کارگاه‌ها</option><option v-for="w in state.workshops" :key="w.shop" :value="w.shop">کارگاه {{fa(Number(w.shop))}}</option></select></label>
   <label>مرحله و واحد<select v-model="kind"><option value="all">همه مراحل (نمودار جداگانه)</option><option v-for="c in choices" :key="c.key" :value="c.key">{{c.label}}</option></select></label>
   <label>بازه نمودار<select v-model="period"><option value="daily">روزانه · ماه {{state.month}}</option><option value="monthly">ماهانه · دوره‌های دارای ثبت</option></select></label>
  </div>
  <p class="trend-note">روزانه: ماه انتخاب‌شده در ابتدای داشبورد. ماهانه: ماه‌های ثبت‌شده؛ ماه جاری هنوز کامل نیست و در اوج/کف ماهانه لحاظ نمی‌شود. کمترین وصول ثبت‌شده، کف ظرفیت نیست. روز یا ماه فاقد رسید به معنی تولید صفر نیست.</p>
  <div class="legend"><span><i class="legend-high"></i> بیشترین ثبت</span><span><i class="legend-low"></i> کمترین ثبت</span><span><i class="legend-missing"></i> فاقد ثبت</span><span><i class="legend-open"></i> دوره جاری</span></div>
  <article v-for="w in cards" :key="w.shop" class="trend-shop">
   <h3>کارگاه {{fa(Number(w.shop))}}</h3>
   <p v-if="w.trendPartial||w.receiptState!=='available'" class="trend-warning">پوشش داده ناقص است؛ مقادیر فقط از ثبت‌های موجود محاسبه شده‌اند.</p>
   <p v-if="!w.series.length" class="trend-empty">برای مرحله و واحد انتخاب‌شده، رسید معتبری در داده‌های فعلی یافت نشد.</p>
   <div class="trend-grid">
    <article v-for="s in w.series" :key="key(s)" class="trend-card" :class="stageTone(s.stage)">
     <h4>{{stageTitle(s.stage)}} <small>({{s.unit}})</small></h4>
     <div class="trend-kpis">
      <div class="peak"><span>اوج ثبت</span><b>{{fa(extremes(s).high?.quantity)}} <small>{{s.unit}}</small></b><small>{{extremes(s).high?.periods.join('، ')||'داده کافی نیست'}}</small></div>
      <div class="trough"><span>کف ثبت</span><b>{{fa(extremes(s).low?.quantity)}} <small>{{s.unit}}</small></b><small>{{extremes(s).low?.periods.join('، ')||'داده کافی نیست'}}</small></div>
     </div>
     <p v-if="!chartRows(s).some(d=>d.quantity!=null)" class="trend-empty">در این بازه ثبت معتبر موجود نیست.</p>
     <div v-else class="graph-wrap">
      <div class="graph" :aria-label="stageTitle(s.stage)+' کارگاه '+fa(Number(w.shop))+' '+s.unit" :style="{gridTemplateColumns:'repeat('+Math.max(1,chartRows(s).length)+',minmax(24px,1fr))'}">
       <button v-for="d in chartRows(s)" :key="d.period" type="button" class="graph-day" :class="{high:isHigh(s,d),low:isLow(s,d),missing:d.quantity==null,ongoing:d.inProgress,chosen:detail(w,s)?.period===d.period}" :aria-label="d.period+'، '+(d.quantity==null?'فاقد ثبت':fa(d.quantity)+' '+s.unit)" :aria-pressed="detail(w,s)?.period===d.period" @click="pick(w,s,d)">
        <span class="bar-area"><i :style="{height:height(s,d)}"></i><em v-if="d.quantity==null">—</em></span><small>{{periodLabel(d)}}</small>
       </button>
      </div>
     </div>
     <div v-if="detail(w,s)" class="detail">
      <strong>{{detail(w,s).period}} · {{detail(w,s).quantity==null?'فاقد رسید':fa(detail(w,s).quantity)+' '+s.unit}}</strong>
      <template v-if="detail(w,s).quantity!=null"><p>{{fa(detail(w,s).recordedDays)}} روز ثبت‌شده · {{fa(detail(w,s).productCount)}} کالای متفاوت</p><p v-if="detail(w,s).topProduct">ترکیب تولید: بیشترین مقدار ثبت‌شده برای {{detail(w,s).topProduct.name}} ({{fa(detail(w,s).topProduct.quantity)}} {{s.unit}})</p></template>
      <p v-if="period==='daily'&&detail(w,s).calendarClosed">طبق تقویم برنامه‌ریزی، این روز غیرکاری است؛ این موضوع به‌تنهایی دلیل مقدار تولید نیست.</p>
      <p v-if="period==='daily'&&detail(w,s).outage" class="observed">در گزارش تأییدشده همین کارگاه، بیشترین مدت قطعی برق ثبت‌شده: {{fa(detail(w,s).outage.maximumMinutes)}} دقیقه ({{fa(detail(w,s).outage.reports)}} گزارش؛ جمع نشده).</p>
      <p v-else-if="period==='daily'">گزارش تأییدشده قطعی برق برای این روز {{w.outagePartial?'در پوشش فعلی کامل نیست':'یافت نشد'}}.</p>
      <p v-if="period==='monthly'&&detail(w,s).quantity!=null" class="observed">{{detail(w,s).outageReportedDays?fa(detail(w,s).outagePositiveDays)+' روز با قطعی برق از '+fa(detail(w,s).outageReportedDays)+' روز دارای گزارش تأییدشده':(w.outagePartial?'پوشش گزارش تأییدشده قطعی برق ناقص است.':'گزارش تأییدشده قطعی برق در این ماه یافت نشد.')}}</p>
      <p class="unknown">دلیل قطعی اوج یا کف، از جمله وضعیت دستگاه، مواد یا نیروی انسانی، از اطلاعات موجود اثبات نشده است. موارد بالا فقط زمینه ثبت‌شده‌اند.</p>
     </div>
    </article>
   </div>
  </article>
 </section>
</template>
<style scoped>
.trend-shell{margin-top:22px;border:1px solid #d5e0ec;padding:clamp(12px,2.4vw,25px);border-radius:22px;background:#f3f6fa;color:#192f45}.trend-hero{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:clamp(16px,3vw,30px);border-radius:18px;background:linear-gradient(125deg,#18385c,#253f83 55%,#086c6b);color:white}.trend-hero h2{margin:4px 0;font-size:clamp(20px,3vw,30px)}.trend-hero p{margin:6px 0;font-size:13px;line-height:1.75;color:#e3edf8}.hero-icon{font-size:clamp(34px,6vw,65px);opacity:.8}.trend-controls{display:flex;flex-wrap:wrap;gap:10px;margin:17px 0}.trend-controls label{display:grid;gap:5px;font-size:12px;flex:1;min-width:min(100%,160px);color:#43586e}.trend-controls select{font:inherit;min-height:44px;background:white;border:1px solid #b9cddd;border-radius:10px;padding:8px;color:#15394a}.trend-note,.trend-empty,.trend-warning{font-size:13px;line-height:1.8}.trend-note{color:#42576e}.trend-warning{background:#fff0d6;color:#805212;border-radius:10px;padding:10px}.legend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#42576e;margin:12px 0}.legend span{display:inline-flex;align-items:center;gap:5px}.legend i{width:12px;height:12px;border-radius:3px}.legend-high{background:#16885e}.legend-low{background:#d77d12}.legend-missing{background:#c9d4df;border:1px dashed #8294a8}.legend-open{background:#6983c4;outline:1px dashed #294886}.trend-shop{padding:10px 0;border-top:1px solid #d6e0e9}.trend-shop h3{margin:8px 0 12px}.trend-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:12px}.trend-card{--tone:#245fb4;background:white;padding:13px;border:1px solid #d9e3ed;border-radius:15px;min-width:0;box-shadow:0 6px 15px #1d415b09}.trend-card.purple{--tone:#7c4cba}.trend-card.teal{--tone:#128a85}.trend-card h4{margin:0 0 10px;color:var(--tone);font-size:16px}.trend-card h4 small{font-weight:500}.trend-kpis{display:grid;grid-template-columns:1fr 1fr;gap:8px}.trend-kpis>div{border-radius:11px;padding:10px;display:grid;gap:4px;overflow-wrap:anywhere;min-width:0}.peak{background:#e5f7ed;color:#08613c}.trough{background:#fff0d8;color:#975209}.trend-kpis b{font-size:19px}.trend-kpis span,.trend-kpis small{font-size:11px;line-height:1.7}.graph-wrap{overflow-x:auto;margin:15px 0 8px;overscroll-behavior:contain}.graph{display:grid;gap:3px;min-width:max-content;direction:rtl;height:160px;background:repeating-linear-gradient(to top,#fff 0,#fff 28px,#eef2f6 29px,#eef2f6 30px);border-bottom:1px solid #d2deea}.graph-day{border:0;background:transparent;display:grid;grid-template-rows:minmax(0,1fr) 23px;gap:2px;min-width:24px;padding:2px 1px;cursor:pointer;color:#344a60;font:inherit}.graph-day small{font-size:9px;white-space:nowrap;direction:ltr;align-self:center}.bar-area{display:flex;position:relative;align-items:flex-end;justify-content:center;min-height:0}.bar-area i{width:80%;background:var(--tone);border-radius:4px 4px 1px 1px;display:block}.graph-day.high .bar-area i{background:#16885e}.graph-day.low:not(.high) .bar-area i{background:#d77d12}.graph-day.ongoing .bar-area i{outline:2px dashed #6983c4}.graph-day.missing em{font-size:12px;color:#9aa8b8}.graph-day.chosen{background:#e1e9f4;border-radius:5px;outline:1px solid var(--tone)}.graph-day:focus-visible,.trend-controls select:focus-visible{outline:2px solid #265faf;outline-offset:2px}.detail{background:#f5f8fc;padding:11px;border-radius:10px;font-size:12px;line-height:1.8}.detail p{margin:5px 0}.observed{color:#096344}.unknown{color:#655632}.detail strong{color:var(--tone);font-size:13px}.trend-empty{color:#52667b;background:#f8fafc;padding:8px;border-radius:10px}@media(max-width:480px){.trend-controls{display:grid;grid-template-columns:1fr}.trend-kpis b{font-size:16px}.trend-hero{padding:14px}.trend-card{padding:10px}}
</style>
