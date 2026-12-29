<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import {targetGrid} from '../shared/saba-target-calendar.mjs'
import {tehranToday} from '../shared/saba-survey.mjs'
import SabaSelectedDayProduction from './SabaSelectedDayProduction.vue'
const props=defineProps({month:String,allowedShops:Array,statusSnapshot:Object})
const today=tehranToday(),daysByShop=ref({}),plans=ref({}),activeDay=ref(''),view=ref('actual'),busy=ref(false),partial=ref(false),loaded=ref(false)
const shops=computed(()=>props.allowedShops?.filter(w=>['1','2'].includes(w))??[])
const fa=n=>new Intl.NumberFormat('fa-IR').format(n),faDate=s=>String(s??'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)])
const weekdayNames=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'],weekdays=['ش','ی','د','س','چ','پ','ج']
const planByDay=computed(()=>{const days=new Map();for(const shop of shops.value){for(const r of plans.value[shop]?.rows??[]){if(!Number.isFinite(r.quantity)||r.quantity<=0||!r.unit)continue;const a=days.get(r.date)??[];a.push({...r,shop,name:plans.value[shop]?.targets?.find(t=>t.code===r.code&&t.unit===r.unit)?.name??r.code});days.set(r.date,a)}}return days})
function quantities(rows){const totals=new Map();for(const r of rows)totals.set(r.unit,(totals.get(r.unit)??0)+r.quantity);return [...totals].map(([unit,quantity])=>({unit,quantity}))}
const unitLabel=u=>u==='عدد'?'تکی':u
const grid=computed(()=>targetGrid(props.month,[],today).map(d=>{const assigned=planByDay.value.get(d.date)??[];return {...d,planned:quantities(assigned),workshops:d.blank?[]:shops.value.filter(w=>(daysByShop.value[w]??[]).includes(d.date)||(props.statusSnapshot?.rows??[]).some(r=>String(r.workshop)===w&&r.date===d.date&&r.actualTotals?.some(x=>x.quantity>0)))}}))
const dayPlans=computed(()=>shops.value.map(w=>({shop:w,rows:(planByDay.value.get(activeDay.value)??[]).filter(r=>r.shop===w)})))
const dayLabel=d=>faDate(d.date)+'، '+(d.workshops.length?'تولید ثبت‌شده '+d.workshops.map(w=>'کارگاه '+fa(Number(w))).join('، '):!d.working?'تعطیل':loaded.value&&!partial.value?'بدون گزارش':'وضعیت نامشخص')+(view.value==='plan'?', برنامه '+d.planned.map(r=>fa(r.quantity)+' '+unitLabel(r.unit)).join('، '):'')
let seq=0,controller=null
async function load(refresh=false){
 if(import.meta.server)return
 const id=++seq,m=props.month;controller?.abort();controller=new AbortController();const signal=controller.signal
 if(!refresh){daysByShop.value={};plans.value={};loaded.value=false;activeDay.value=grid.value.find(d=>d.today)?.date??grid.value.find(d=>d.working)?.date??grid.value.find(d=>d.date)?.date??''}
 busy.value=true;partial.value=false
 const dates={...daysByShop.value},p={...plans.value}
 const requests=shops.value.flatMap(w=>[
  (async()=>{try{const x=await $fetch('/api/planning/saba-production-dates',{query:{month:m,workshop:w},signal,timeout:12000,cache:'no-store',retry:0});if(x.shop!==w||x.month!==m||!Array.isArray(x.dates))throw Error();dates[w]=x.dates;if(id===seq){daysByShop.value={...dates};partial.value||=x.partial===true}}catch{if(id===seq)partial.value=true}})(),
  (async()=>{try{const x=await $fetch('/api/planning/saba-target-calendar',{query:{month:m,workshop:w},signal,timeout:12000,cache:'no-store',retry:0});if(x.shop!==w||x.month!==m||!Array.isArray(x.rows))throw Error();p[w]=x;if(id===seq)plans.value={...p}}catch{if(id===seq)partial.value=true}})()
 ])
 await Promise.allSettled(requests)
 if(id===seq){busy.value=false;loaded.value=true}
}
watch(()=>[props.month,shops.value.join('|')],()=>void load(),{immediate:true})
onBeforeUnmount(()=>{seq++;controller?.abort()})
useVisibleLiveRefresh(async()=>{await load(true);return !partial.value},{enabled:()=>!busy.value,interval:60000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="all-board" dir="rtl" aria-label="تقویم همه کارگاه‌ها">
  <div class="calendar-mode" role="group" aria-label="نوع تقویم"><button type="button" :class="{active:view==='plan'}" :aria-pressed="view==='plan'" @click="view='plan'">تقویم برنامه‌ریزی</button><button type="button" :class="{active:view==='actual'}" :aria-pressed="view==='actual'" @click="view='actual'">تقویم تولید</button></div>
  <div class="calendar-legend"><span><i class="record-dot"></i> تولید ثبت‌شده</span><span v-if="view==='plan'"><i class="plan-dot"></i> روز دارای برنامه</span><span><i class="closed-dot"></i> تعطیل</span><span><i class="selected-dot"></i> روز انتخابی</span></div>
  <p v-if="busy&&!loaded" class="calendar-note" role="status">در حال دریافت اطلاعات…</p>
  <div v-if="partial" class="calendar-warning" role="alert"><span>بخشی از اطلاعات دریافت نشد؛ داده‌های موجود نمایش داده می‌شوند.</span><button type="button" :disabled="busy" @click="load(true)">تلاش مجدد</button></div>
  <div class="all-grid"><span v-for="(w,i) in weekdays" :key="i" class="weekday" :aria-label="weekdayNames[i]">{{w}}</span><template v-for="d in grid" :key="d.key"><span v-if="d.blank" aria-hidden="true"></span><button v-else type="button" class="day" :class="{recorded:d.workshops.length,planned:view==='plan'&&d.planned.length,closed:!d.working&&!d.workshops.length,selected:d.date===activeDay,today:d.today}" :aria-label="dayLabel(d)" :aria-pressed="d.date===activeDay" :aria-current="d.today?'date':undefined" @click="activeDay=d.date">
   <strong>{{fa(d.n)}}</strong>
   <template v-if="view==='plan'"><small v-for="r in d.planned.slice(0,2)" :key="r.unit" class="quantity">{{fa(r.quantity)}} <span>{{unitLabel(r.unit)}}</span></small><small v-if="d.planned.length>2">+{{fa(d.planned.length-2)}}</small><small v-if="!d.planned.length&&!d.working">تعطیل</small></template>
   <template v-else><span v-if="d.workshops.length" class="workshop-markers"><span v-for="w in d.workshops" :key="w" :title="'کارگاه '+fa(Number(w))">{{fa(Number(w))}}</span></span><small v-else-if="!d.working">تعطیل</small><small v-else-if="loaded&&!partial&&(d.past||d.today)" class="none-label">بدون ثبت</small></template>
  </button></template></div>
  <SabaSelectedDayProduction v-if="activeDay" :date="activeDay" shop="all" :allowed-shops="shops"/>
  <section v-if="activeDay" class="all-goals"><h3>برنامه و اهداف روز <bdi dir="ltr">{{faDate(activeDay)}}</bdi></h3><article v-for="p in dayPlans" :key="p.shop"><h4>کارگاه {{fa(Number(p.shop))}}</h4><p v-if="!p.rows.length">{{plans[p.shop]?'هدف روز ثبت نشده':'برنامه در دسترس نیست'}}</p><div v-for="r in p.rows" :key="r.code+'|'+r.unit" class="goal"><span>{{r.name}}</span><b>{{fa(r.quantity)}} {{r.unit==='عدد'?'محصول تکی':r.unit}}</b></div></article></section>
 </section>
</template>
<style scoped>
.all-board{margin:8px 0;background:#fff;border:1px solid #d6e5e3;border-radius:16px;padding:clamp(8px,2vw,20px);color:#16473f;min-width:0;box-sizing:border-box}
.calendar-mode{display:flex;gap:6px;padding:4px;border-radius:11px;background:#e8f3f0;margin:0 0 10px}.calendar-mode button{flex:1;min-width:0;min-height:44px;border:0;border-radius:8px;padding:7px;background:transparent;color:#225c57;font:inherit;font-weight:700;cursor:pointer}.calendar-mode button.active{background:#176e64;color:#fff}
.calendar-legend{display:flex;flex-wrap:wrap;gap:8px 12px;font-size:.73rem;color:#436b61;padding:4px 0}.calendar-legend span{display:inline-flex;align-items:center;gap:4px}.calendar-legend i{width:9px;height:9px;display:inline-block;border-radius:3px;flex-shrink:0}.record-dot{background:#58b77e}.plan-dot{background:#9ab7eb}.closed-dot{background:#ddd}.selected-dot{border:2px solid #087b75}
.all-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:9px 0}.weekday{text-align:center;font-size:.88rem;font-weight:700}.day{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;min-height:76px;border:1px solid #cfe0d9;background:#fff;border-radius:9px;padding:5px 2px;color:#23483f;text-align:center;font:inherit;min-width:0;overflow-wrap:anywhere;cursor:pointer}
.day strong{font-size:clamp(.87rem,2.4vw,1.08rem);line-height:1.55}.day.recorded{background:#d9f4e1;border-color:#57b579}.day.planned:not(.recorded){background:#e8f1fd;border-color:#94b1d5}.day.closed{background:#f0f0f0;color:#7a7a7a}.day.selected{outline:2px solid #087b75;outline-offset:1px}.day.today strong{border-bottom:2px solid #087b75}.day small{font-size:.67rem;line-height:1.3}.quantity{font-weight:600}.quantity span{font-size:.65em}.workshop-markers{display:flex;gap:3px;flex-wrap:wrap;justify-content:center}.workshop-markers span{min-width:17px;height:17px;display:grid;place-items:center;background:#197349;color:#fff;border-radius:5px;line-height:1;font-size:.65rem}
.calendar-note{font-size:.85rem;color:#547469}.calendar-warning{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;color:#86511c;background:#fff1d2;border-radius:9px;padding:8px;font-size:.82rem}.calendar-warning button{min-height:44px;border:1px solid #be9047;border-radius:7px;background:white;color:#86511c;font:inherit;padding:5px 9px}
.all-goals h3{display:flex;gap:6px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:1rem}.all-goals h3 bdi{font-size:.85rem;color:#537369}.goal{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;padding:9px 4px;border-top:1px solid #dfece7;font-size:.86rem}.goal span{min-width:0;overflow-wrap:anywhere}.goal b{white-space:nowrap}.all-goals article{background:#f7fbf8;border-radius:10px;padding:8px;margin:8px 0}.all-goals h4{margin:4px 0 8px}.calendar-mode button:focus-visible,.day:focus-visible,.calendar-warning button:focus-visible{outline:2px solid #14695a;outline-offset:2px}
@media(max-width:600px){.all-grid{gap:3px}.day{min-height:59px;padding:3px 1px;gap:2px}.day small{font-size:.58rem}.calendar-mode button{font-size:.83rem;padding:6px 3px}.calendar-legend{gap:6px 9px;font-size:.66rem}.none-label{font-size:.53rem!important}}
</style>
