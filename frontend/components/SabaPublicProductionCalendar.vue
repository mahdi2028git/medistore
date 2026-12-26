<script setup>
import {computed,ref} from 'vue'
import {solar,tehranToday,monthDates,digits} from '../shared/saba-survey.mjs'
import {officialCalendarKnown,isOfficialHoliday,isSabaClosedDay,sabaWeekday} from '../shared/saba-period.mjs'
const props=defineProps({snapshot:{type:Object,required:true}})
const publicCalendarSnapshot=computed(()=>props.snapshot)
const today=tehranToday(),workshop=ref('1'),month=ref(today.slice(0,7)),selected=ref(today),statusScope=ref('month')
const names=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const weekdays=['ش','ی','د','س','چ','پ','ج'],fullWeek=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه']
const fa=n=>String(n??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const monthKey=computed(()=>month.value.replace('/','-')),dates=computed(()=>monthDates(month.value+'/01')),known=computed(()=>officialCalendarKnown(monthKey.value))
const label=computed(()=>names[Number(month.value.slice(-2))-1]+' '+fa(month.value.slice(0,4)))
const stageLabels={cut:'برش',intermediate:'محصول نیمه‌ساخته',set:'ست',finished:'محصول ساخته‌شده',other:'سایر'}
const stageOrder=Object.keys(stageLabels)
const publicRows=computed(()=>publicCalendarSnapshot.value.rows.filter(r=>r.workshop===workshop.value&&r.date.startsWith(month.value+'/')))
const monthModels=computed(()=>publicCalendarSnapshot.value.months.find(r=>r.workshop===workshop.value&&r.month===month.value)?.producedModels??null)
const number=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(v)
const grid=computed(()=>{
 const first=sabaWeekday(monthKey.value,1);if(first===null)return []
 const cells=Array.from({length:(first+1)%7},(_,i)=>({key:'empty'+i}))
 for(const date of dates.value){const n=Number(date.slice(-2)),closed=known.value&&(isOfficialHoliday(monthKey.value,n)||isSabaClosedDay(monthKey.value,n));cells.push({key:date,date,n,closed,data:publicRows.value.find(r=>r.date===date)})}
 while(cells.length%7)cells.push({key:'tail'+cells.length})
 return cells
})
const picked=computed(()=>grid.value.find(c=>c.date===selected.value))
const dayTotals=computed(()=>picked.value?.data?.actualTotals??[])
const periodTitle=computed(()=>statusScope.value==='month'?'وضعیت ماه تا روز انتخابی':'وضعیت دهه '+['اول','دوم','سوم'][Number(statusScope.value)-1]+' تا روز انتخابی')
const periodTotals=computed(()=>{const cutoff=selected.value<today?selected.value:today,groups=new Map();for(const d of publicRows.value){if(d.date>cutoff||statusScope.value!=='month'&&Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))!==Number(statusScope.value))continue;for(const r of d.actualTotals){const k=r.stage+'|'+r.unit,g=groups.get(k)||{stage:r.stage,unit:r.unit,quantity:0};g.quantity+=r.quantity;groups.set(k,g)}}return [...groups.values()].sort((a,b)=>stageOrder.indexOf(a.stage)-stageOrder.indexOf(b.stage))})
function changeMonth(offset){let [y,m]=month.value.split('/').map(Number);m+=offset;if(m===0){m=12;y--}if(m===13){m=1;y++}const next=solar(y+'/'+m+'/01');if(next){month.value=next.slice(0,7);selected.value=month.value===today.slice(0,7)?today:next}}
function setMonth(event){const x=solar(digits(event.target.value).trim()+'/01');if(x){month.value=x.slice(0,7);selected.value=month.value===today.slice(0,7)?today:x}else event.target.value=month.value}
</script>
<template>
 <section class="public-calendar" dir="rtl" aria-label="تقویم تولید">
  <header class="top"><div><p>توسعه تجهیز صبا</p><h2>تقویم تولید</h2></div><label>کارگاه<select v-model="workshop"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label></header>
  <div class="calendar">
   <div class="month"><button @click="changeMonth(-1)" type="button" aria-label="ماه قبل">‹</button><div><h3>{{label}}</h3><input :value="month" @change="setMonth" aria-label="ماه شمسی" dir="ltr"></div><button @click="changeMonth(1)" type="button" aria-label="ماه بعد">›</button></div>
   <div v-if="grid.length" class="grid"><span v-for="(w,i) in weekdays" :key="w" class="weekday" :aria-label="fullWeek[i]">{{w}}</span><template v-for="c in grid" :key="c.key"><span v-if="!c.date" aria-hidden="true" class="blank"></span><button v-else type="button" :class="['day',{selected:c.date===selected,closed:c.closed,today:c.date===today}]" :aria-pressed="c.date===selected" @click="selected=c.date"><strong>{{fa(c.n)}}</strong><small v-if="known">{{c.closed?'تعطیل':'کاری'}}</small><small v-if="c.date===today">امروز</small><small v-if="c.data?.orderedModels!=null" class="count">{{number(c.data.orderedModels)}}<template v-if="monthModels!==null"> از {{number(monthModels)}}</template> محصول</small><small v-if="c.data?.actualTotals?.length" class="record-dot" aria-label="دارای گزارش">●</small></button></template></div>
   <p v-if="!known" class="note">تقویم تعطیلات این سال هنوز تأیید نشده است.</p>
  </div>
  <section class="selected-summary"><div><bdi dir="ltr">{{fa(selected)}}</bdi><p>{{known?(picked?.closed?'تعطیل':'روز کاری'):'روز نامشخص'}}</p></div><a v-if="known&&picked&&!picked.closed" :href="'/production/workshop-report?workshop='+workshop+'&date='+encodeURIComponent(selected)">ثبت گزارش تولید</a></section>
  <section class="summary-block"><h3>محصولات تولیدی</h3><div v-if="dayTotals.length" class="cards"><article v-for="r in dayTotals" :key="r.stage+'|'+r.unit"><h4>{{stageLabels[r.stage]||stageLabels.other}}</h4><span>تعداد ثبت‌شده</span><strong>{{number(r.quantity)}} {{r.unit}}</strong></article></div><p v-else>هنوز گزارش نداریم.</p></section>
  <section class="summary-block"><label class="period-selector">وضعیت بر اساس<select v-model="statusScope"><option value="month">ماه</option><option value="1">دهه اول</option><option value="2">دهه دوم</option><option value="3">دهه سوم</option></select></label><h3>{{periodTitle}}</h3><div v-if="periodTotals.length" class="cards"><article v-for="r in periodTotals" :key="r.stage+'|'+r.unit"><h4>{{stageLabels[r.stage]||stageLabels.other}}</h4><span>تعداد ثبت‌شده</span><strong>{{number(r.quantity)}} {{r.unit}}</strong></article></div><p v-else>هنوز گزارش نداریم.</p></section>
  <p class="snapshot-note">سوابق عمومی تا {{fa(publicCalendarSnapshot.asOf)}}. گزارش‌های جدید در این نما هنوز دریافت نشده‌اند.</p>
 </section>
</template>
<style scoped>
.public-calendar{max-width:100%;margin:auto;color:#214e40;line-height:1.55}.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:linear-gradient(125deg,#174a43,#176b54);color:white;padding:16px;border-radius:18px}.top p,.top h2,.month h3,.selected-summary p{margin:0}.top label{display:grid;gap:5px;font-size:.8rem}.top select,.month input{font:inherit;font-size:16px;border:1px solid #c9e6d7;border-radius:8px;padding:8px;background:white;color:#214e40;min-height:44px;box-sizing:border-box}.calendar{background:#fff;border:1px solid #d5e7db;border-radius:18px;padding:10px;margin:12px 0}.month{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}.month>div{text-align:center}.month input{max-width:130px;text-align:center}.month button,.day{font:inherit;cursor:pointer;border:1px solid #cfe4dc;background:#fff;color:#214e40;border-radius:9px;min-height:44px}.month button{font-size:1.5rem;min-width:44px}.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;direction:rtl}.weekday{text-align:center;font-size:.8rem;color:#537369}.day,.blank{min-width:0;min-height:70px;padding:5px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:3px;box-sizing:border-box}.day strong{font-size:1.15rem}.day small{font-size:.67rem}.day.closed{color:#8f3939;background:#fff2ef;border-color:#efcfc9}.day.selected{background:#166b54;color:white;border-color:#166b54;outline:2px solid #166b54;outline-offset:1px}.day.closed.selected{background:#fff0ee;color:#833d3d;border-color:#a64747;outline:2px solid #a64747}.day.today strong{font-weight:900}.blank{background:#f3f7f5;border-radius:8px}.day:focus-visible,.month button:focus-visible,.month input:focus-visible{outline:2px solid #166b54;outline-offset:2px}.selected-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px;background:#fff;border:1px solid #d5e7db;border-radius:15px}.selected-summary a{min-height:44px;display:flex;align-items:center;padding:8px 12px;background:#166b54;color:white;border-radius:10px;text-decoration:none}.note{font-size:.8rem;color:#8f3939}@media(max-width:600px){.top{padding:10px}.calendar{padding:5px}.grid{gap:2px}.day,.blank{min-height:62px;padding:2px}.day small{font-size:.6rem}.day strong{font-size:1rem}}

.count{font-size:.64rem;line-height:1.2;overflow-wrap:anywhere}.record-dot{color:#16834f}.day.selected .record-dot{color:#d8f8e6}.day.closed.selected .record-dot{color:#16834f}.summary-block{margin:12px 0;padding:14px;border:1px solid #d5e7db;border-radius:16px;background:white}.summary-block h3,.summary-block p{margin:0 0 8px}.summary-block h3{font-size:1.12rem}.summary-block p{color:#61776b;font-size:.86rem}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.cards article{padding:10px;border:1px solid #cfe4dc;border-radius:12px;background:#f0f8f2;display:grid;gap:4px;min-width:0}.cards h4{margin:0;color:#125440}.cards span{font-size:.8rem;color:#486b5a}.cards strong{font-size:1.2rem;color:#166b54;overflow-wrap:anywhere}.period-selector{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;font-size:.9rem}.period-selector select{font:inherit;font-size:16px;padding:8px;border:1px solid #c9e6d7;border-radius:8px;background:white;min-height:44px}.snapshot-note{font-size:.8rem;color:#61776b;margin:10px}.day{min-height:84px}@media(max-width:600px){.day{min-height:73px}.cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.cards strong{font-size:1rem}.count{font-size:.58rem}.summary-block{padding:10px}}
</style>
