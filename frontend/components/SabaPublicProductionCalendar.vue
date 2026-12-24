<script setup>
import {computed,ref} from 'vue'
import {solar,tehranToday,monthDates,digits} from '../shared/saba-survey.mjs'
import {officialCalendarKnown,isOfficialHoliday,isSabaClosedDay,sabaWeekday} from '../shared/saba-period.mjs'
const today=tehranToday(),workshop=ref('1'),month=ref(today.slice(0,7)),selected=ref(today)
const names=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const weekdays=['ش','ی','د','س','چ','پ','ج'],fullWeek=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه']
const fa=n=>String(n??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const monthKey=computed(()=>month.value.replace('/','-')),dates=computed(()=>monthDates(month.value+'/01')),known=computed(()=>officialCalendarKnown(monthKey.value))
const label=computed(()=>names[Number(month.value.slice(-2))-1]+' '+fa(month.value.slice(0,4)))
const grid=computed(()=>{
 const first=sabaWeekday(monthKey.value,1);if(first===null)return []
 const cells=Array.from({length:(first+1)%7},(_,i)=>({key:'empty'+i}))
 for(const date of dates.value){const n=Number(date.slice(-2)),closed=known.value&&(isOfficialHoliday(monthKey.value,n)||isSabaClosedDay(monthKey.value,n));cells.push({key:date,date,n,closed})}
 while(cells.length%7)cells.push({key:'tail'+cells.length})
 return cells
})
const picked=computed(()=>grid.value.find(c=>c.date===selected.value))
function changeMonth(offset){let [y,m]=month.value.split('/').map(Number);m+=offset;if(m===0){m=12;y--}if(m===13){m=1;y++}const next=solar(y+'/'+m+'/01');if(next){month.value=next.slice(0,7);selected.value=month.value===today.slice(0,7)?today:next}}
function setMonth(event){const x=solar(digits(event.target.value).trim()+'/01');if(x){month.value=x.slice(0,7);selected.value=month.value===today.slice(0,7)?today:x}else event.target.value=month.value}
</script>
<template>
 <section class="public-calendar" dir="rtl" aria-label="تقویم تولید">
  <header class="top"><div><p>توسعه تجهیز صبا</p><h2>تقویم تولید</h2></div><label>کارگاه<select v-model="workshop"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label></header>
  <div class="calendar">
   <div class="month"><button @click="changeMonth(-1)" type="button" aria-label="ماه قبل">‹</button><div><h3>{{label}}</h3><input :value="month" @change="setMonth" aria-label="ماه شمسی" dir="ltr"></div><button @click="changeMonth(1)" type="button" aria-label="ماه بعد">›</button></div>
   <div v-if="grid.length" class="grid"><span v-for="(w,i) in weekdays" :key="w" class="weekday" :aria-label="fullWeek[i]">{{w}}</span><template v-for="c in grid" :key="c.key"><span v-if="!c.date" aria-hidden="true" class="blank"></span><button v-else type="button" :class="['day',{selected:c.date===selected,closed:c.closed,today:c.date===today}]" :aria-pressed="c.date===selected" @click="selected=c.date"><strong>{{fa(c.n)}}</strong><small v-if="known">{{c.closed?'تعطیل':'کاری'}}</small><small v-if="c.date===today">امروز</small></button></template></div>
   <p v-if="!known" class="note">تقویم تعطیلات این سال هنوز تأیید نشده است.</p>
  </div>
  <section class="selected-summary"><div><bdi dir="ltr">{{fa(selected)}}</bdi><p>{{known?(picked?.closed?'تعطیل':'روز کاری'):'روز نامشخص'}}</p></div><a v-if="selected===today&&known&&!picked?.closed" :href="'/surveys?workshop='+workshop">فرم گزارش کارگاه {{fa(workshop)}}</a></section>
 </section>
</template>
<style scoped>
.public-calendar{max-width:100%;margin:auto;color:#214e40;line-height:1.55}.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:linear-gradient(125deg,#174a43,#176b54);color:white;padding:16px;border-radius:18px}.top p,.top h2,.month h3,.selected-summary p{margin:0}.top label{display:grid;gap:5px;font-size:.8rem}.top select,.month input{font:inherit;font-size:16px;border:1px solid #c9e6d7;border-radius:8px;padding:8px;background:white;color:#214e40;min-height:44px;box-sizing:border-box}.calendar{background:#fff;border:1px solid #d5e7db;border-radius:18px;padding:10px;margin:12px 0}.month{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}.month>div{text-align:center}.month input{max-width:130px;text-align:center}.month button,.day{font:inherit;cursor:pointer;border:1px solid #cfe4dc;background:#fff;color:#214e40;border-radius:9px;min-height:44px}.month button{font-size:1.5rem;min-width:44px}.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;direction:rtl}.weekday{text-align:center;font-size:.8rem;color:#537369}.day,.blank{min-width:0;min-height:70px;padding:5px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:3px;box-sizing:border-box}.day strong{font-size:1.15rem}.day small{font-size:.67rem}.day.closed{color:#8f3939;background:#fff2ef;border-color:#efcfc9}.day.selected{background:#166b54;color:white;border-color:#166b54;outline:2px solid #166b54;outline-offset:1px}.day.closed.selected{background:#fff0ee;color:#833d3d;border-color:#a64747;outline:2px solid #a64747}.day.today strong{font-weight:900}.blank{background:#f3f7f5;border-radius:8px}.day:focus-visible,.month button:focus-visible,.month input:focus-visible{outline:2px solid #166b54;outline-offset:2px}.selected-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px;background:#fff;border:1px solid #d5e7db;border-radius:15px}.selected-summary a{min-height:44px;display:flex;align-items:center;padding:8px 12px;background:#166b54;color:white;border-radius:10px;text-decoration:none}.note{font-size:.8rem;color:#8f3939}@media(max-width:600px){.top{padding:10px}.calendar{padding:5px}.grid{gap:2px}.day,.blank{min-height:62px;padding:2px}.day small{font-size:.6rem}.day strong{font-size:1rem}}
</style>
