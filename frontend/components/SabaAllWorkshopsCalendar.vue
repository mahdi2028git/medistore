<script setup>
import {computed,ref,watch} from 'vue'
import {targetGrid} from '../shared/saba-target-calendar.mjs'
import {tehranToday} from '../shared/saba-survey.mjs'
import SabaSelectedDayProduction from './SabaSelectedDayProduction.vue'
const props=defineProps({month:String,allowedShops:Array,statusSnapshot:Object})
const today=tehranToday(),daysByShop=ref({}),plans=ref({}),activeDay=ref(''),busy=ref(false),partial=ref(false)
const shops=computed(()=>props.allowedShops?.filter(w=>['1','2'].includes(w))??[])
const fa=n=>new Intl.NumberFormat('fa-IR').format(n),weekdays=['ش','ی','د','س','چ','پ','ج']
const grid=computed(()=>targetGrid(props.month,[],today).map(d=>({...d,workshops:d.blank?[]:shops.value.filter(w=>(daysByShop.value[w]??[]).includes(d.date)||(props.statusSnapshot?.rows??[]).some(r=>String(r.workshop)===w&&r.date===d.date&&r.actualTotals?.some(x=>x.quantity>0)))})))
const dayPlans=computed(()=>shops.value.map(w=>({shop:w,rows:(plans.value[w]?.rows??[]).filter(r=>r.date===activeDay.value).map(r=>({...r,name:plans.value[w]?.targets?.find(t=>t.code===r.code&&t.unit===r.unit)?.name??r.code}))})))
let seq=0
async function load(refresh=false){if(import.meta.server)return;const id=++seq,m=props.month;if(!refresh){daysByShop.value={};plans.value={};activeDay.value=grid.value.find(d=>d.today)?.date??grid.value.find(d=>d.working)?.date??grid.value.find(d=>d.date)?.date??''}busy.value=true;partial.value=false
 const dates={},p={}
 await Promise.all(shops.value.map(async w=>{try{const x=await $fetch('/api/planning/saba-production-dates',{query:{month:m,workshop:w},cache:'no-store',retry:0});if(x.shop===w&&x.month===m&&Array.isArray(x.dates))dates[w]=x.dates;else throw Error()}catch{if(id===seq)partial.value=true}
 try{const x=await $fetch('/api/planning/saba-target-calendar',{query:{month:m,workshop:w},cache:'no-store',retry:0});if(x.shop===w&&x.month===m&&Array.isArray(x.rows))p[w]=x;else throw Error()}catch{if(id===seq)partial.value=true}}))
 if(id===seq){daysByShop.value=dates;plans.value=p;busy.value=false}
}
watch(()=>[props.month,shops.value.join('|')],()=>void load(),{immediate:true})
useVisibleLiveRefresh(async()=>{await load(true);return !partial.value},{enabled:()=>!busy.value,interval:60000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="all-board" dir="rtl" aria-label="تقویم همه کارگاه‌ها"><header><h2>تقویم همه کارگاه‌ها</h2><NuxtLink :to="{path:'/production/targets',query:{month}}">تعیین اهداف</NuxtLink></header><p v-if="busy">در حال دریافت ثبت‌های دو کارگاه…</p><p v-if="partial">بخشی از اطلاعات در دسترس نیست.</p>
 <div class="all-grid"><span v-for="w in weekdays" :key="w" class="weekday">{{w}}</span><template v-for="d in grid" :key="d.key"><span v-if="d.blank"></span><button v-else type="button" class="day" :class="{recorded:d.workshops.length,closed:!d.working&&!d.workshops.length,selected:d.date===activeDay}" :aria-pressed="d.date===activeDay" @click="activeDay=d.date"><strong>{{fa(d.n)}}</strong><small v-if="d.workshops.length">ثبت‌شده: {{d.workshops.map(w=>'کارگاه '+fa(Number(w))).join('، ')}}</small><small v-else>{{!d.working?'تعطیل':d.past||d.today?'بدون گزارش':''}}</small></button></template></div>
 <SabaSelectedDayProduction v-if="activeDay" :date="activeDay" shop="all" :allowed-shops="shops"/>
 <section v-if="activeDay" class="all-goals"><h3>برنامه و اهداف روز</h3><article v-for="p in dayPlans" :key="p.shop"><h4>کارگاه {{fa(Number(p.shop))}}</h4><p v-if="!p.rows.length">{{plans[p.shop]?'هدف روز ثبت نشده':'برنامه در دسترس نیست'}}</p><div v-for="r in p.rows" :key="r.code+'|'+r.unit" class="goal"><span>{{r.name}}</span><b>{{fa(r.quantity)}} {{r.unit}}</b></div></article></section>
 </section>
</template>
<style scoped>
.all-board{margin:12px 0;background:#fff;border:1px solid #d6e5e3;border-radius:20px;padding:clamp(10px,2vw,24px);color:#16473f}.all-board header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.all-board header a{background:#087b75;color:#fff;padding:10px 14px;border-radius:10px;text-decoration:none}.all-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:12px 0}.weekday{text-align:center;font-weight:700}.day{display:grid;place-items:start;gap:4px;min-height:84px;border:1px solid #cfe0d9;background:#fff;border-radius:10px;padding:5px;color:#23483f;text-align:right;font:inherit;min-width:0;overflow-wrap:anywhere}.day.recorded{background:#d9f4e1;border-color:#57b579}.day.closed{background:#f0f0f0;color:#7a7a7a}.day.selected{outline:2px solid #087b75;outline-offset:1px}.day small{font-size:.68rem}.goal{display:flex;justify-content:space-between;padding:8px;border-top:1px solid #dfece7}.all-goals article{background:#f7fbf8;border-radius:10px;padding:8px;margin:8px 0}@media(max-width:600px){.all-grid{gap:3px}.day{min-height:70px;padding:3px}.day small{font-size:.58rem}}
</style>
