<script setup>
import {computed} from 'vue'
import {tehranToday} from '../shared/saba-survey.mjs'
const props=defineProps({shop:String,summary:Object,loading:Boolean})
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(v)
const date=computed(()=>props.summary?.date??tehranToday())
const dayText=computed(()=>String(date.value||'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d]))
const nominal=computed(()=>props.summary?.nominal)
const historical=computed(()=>props.summary?.historical??[])
const actual=computed(()=>props.summary?.actual??[])
const link=computed(()=>({path:'/dashboard/saba-hourly-capacity',query:{workshop:props.shop,month:date.value.slice(0,7)}}))
</script>
<template>
 <section class="workshop-capacity" dir="rtl" aria-label="ظرفیت روزانه کارگاه">
  <header><h2>ظرفیت روزانه کارگاه {{fa(Number(shop))}}</h2><span>{{dayText}}<small v-if="summary?.working===false"> · تعطیل</small></span></header>
  <div class="cards">
   <article><h3>ظرفیت اسمی روزانه</h3><strong>نیازمند تعیین تخصیص خط</strong><small v-if="nominal?.minutes">{{fa(nominal.minutes/60)}} ساعت کاری معمول</small><small v-if="nominal?.conditionalExample">سقف مشروط کش‌دوزی ست استاندارد: <b>{{fa(nominal.conditionalExample.perDay)}} ست</b> با یک عبور ۲۵ ثانیه‌ای و یک نفر؛ ظرفیت کل کارگاه نیست؛ تخصیص دوخت و بسته‌بندی لازم است.</small><small v-if="nominal?.conditionalExample?.observedMean!=null">همین مدل: میانگین ثبت‌شده {{fa(nominal.conditionalExample.observedMean)}} ست در روز.</small><details v-if="nominal?.scenarios?.length"><summary>سناریوهای اسمی ثبت‌شده کالاها</summary><div v-for="r in nominal.scenarios" :key="r.code+'|'+r.unit" class="scenario"><NuxtLink :to="{path:'/dashboard/saba-hourly-capacity',query:{workshop:shop,month:date.slice(0,7),code:r.code,unit:r.unit,stage:'finished'}}">{{r.name}}</NuxtLink><b>{{fa(r.perDay??r.perHour)}} {{r.unit}} / {{r.perDay==null?'ساعت':'روز'}}</b><small v-if="r.readyCut">با برش آماده</small><small v-if="r.observedMean!=null">میانگین ثبت‌شده همین کالا: {{fa(r.observedMean)}} {{r.unit}} در روز</small></div><small>سناریوهای کالاها با هم جمع نمی‌شوند.</small></details><NuxtLink :to="link" class="setting">تنظیم ظرفیت ساعتی</NuxtLink></article>
   <article><h3>ظرفیت واقعی روزانه</h3><small>میانگین روزهای کاری دارای ثبت نهایی</small><template v-if="summary?.available&&historical.length"><div v-for="r in historical" :key="r.unit" class="rate"><strong>{{r.mean==null?'نیازمند داده':fa(r.mean)+' '+r.unit}}</strong><small>{{fa(r.observedDays)}} روز ثبت‌شده</small></div></template><strong v-else>{{loading?'در حال دریافت…':'نیازمند داده'}}</strong><small v-if="summary?.partial">بخشی از سوابق نیازمند بررسی است.</small></article>
  </div>
  <div class="actual"><span>تولید ثبت‌شده امروز</span><template v-if="summary?.available&&actual.length"><b v-for="r in actual" :key="r.unit">{{r.quantity==null?'نامشخص':fa(r.quantity)}} {{r.unit}}<small v-if="r.partial"> · ناقص</small></b></template><strong v-else>{{loading?'در حال دریافت…':summary?.available?'هنوز گزارش نداریم':'اطلاعات دریافت نشد'}}</strong><small v-if="summary?.actualPartial">ثبت‌های همپوشان جمع نشده‌اند.</small></div>
 </section>
</template>
<style scoped>
.workshop-capacity{margin:14px 0;padding:12px;background:#fff;border:1px solid #dfece7;border-radius:14px}.workshop-capacity header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}.workshop-capacity h2{font-size:1.04rem;margin:0;color:#244f40}.workshop-capacity header span{font-size:.87rem;color:#48685f}.cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cards article{padding:10px;background:#f4faf6;border:1px solid #e1ece6;border-radius:10px;display:grid;gap:5px;align-content:start}.cards h3{font-size:.95rem;margin:0;color:#17694f}.cards strong{font-size:1rem;color:#174e3d}.cards small,.actual small{font-size:.8rem;color:#566f65}.rate,.scenario,.actual{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between}.scenario{padding:6px 0;border-bottom:1px solid #e1ece6;font-size:.82rem}.setting{font-size:.85rem;color:#166c57}.actual{margin-top:10px;padding:9px 10px;background:#e8f4ec;border-radius:10px;font-size:.9rem}.actual b,.actual strong{color:#174e3d}details summary{cursor:pointer;color:#166c57;font-size:.84rem}@media(max-width:480px){.cards{grid-template-columns:1fr}}
</style>
