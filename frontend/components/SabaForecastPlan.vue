<script setup>
import {computed,ref} from 'vue'
import {proposedWorkshopForecast} from '../shared/saba-workshop-forecast.mjs'
const props=defineProps({month:String,shop:String,day:String,history:Array,receiptHistory:Array,goods:Array,closed:Array,historical:Boolean})
const scope=ref('month'),estimate=computed(()=>proposedWorkshopForecast(props))
const f=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(n)
const amount=r=>scope.value==='month'?r.target:scope.value==='day'?r.byDay.find(d=>d.date===props.day)?.qty??null:r.decades.find(d=>d.decade===Number(scope.value))?.quantity??null
const totals=computed(()=>estimate.value.totals.map(t=>({...t,quantity:scope.value==='day'&&!estimate.value.days.includes(props.day)?null:estimate.value.rows.filter(x=>x.unit===t.unit).reduce((s,r)=>s+(amount(r)??0),0)})))
</script>
<template>
 <section class="forecast" dir="rtl">
  <h3>برنامه پیشنهادی تولید · {{month}} · کارگاه {{shop}}</h3><p v-if="historical">بازسازی پیشنهادی از سوابق پیش از ماه؛ هدف واقعی تاریخی محسوب نمی‌شود.</p><p v-if="!estimate.ready" role="status">{{estimate.reason==='calendar-unknown'?'نیازمند تقویم کاری تأییدشده برای این ماه':'نیازمند دادهٔ معتبر سفارش تولید در سه ماه قبل'}}</p><template v-if="estimate.ready">
  <div class="summary"><span>{{f(estimate.days.length)}} روز کاری</span><strong v-for="t in estimate.totals" :key="t.unit">{{f(t.quantity)}} {{t.unit}} ماهانه</strong></div>
  <p>از سفارش‌های واقعی ماه‌های دارای سابقه: {{estimate.availableMonths.join('، ')}}؛ نه سفارش قطعی مشتری. موجودی آزاد و تخصیص ظرفیت هنوز تأیید نشده است.</p>
  <label>بازه برنامه<select v-model="scope"><option value="day">روز انتخابی: {{day}}</option><option value="1">دهه اول</option><option value="2">دهه دوم</option><option value="3">دهه سوم</option><option value="month">ماهانه</option></select></label>
  <p v-if="scope==='day'&&!estimate.days.includes(day)">تعطیل یا خارج از روزهای کاری؛ برنامه روزانه ندارد.</p>
  <template v-else>
   <div class="summary"><strong v-for="t in totals" :key="t.unit">هدف {{f(t.quantity)}} {{t.unit}}</strong></div>
   <div class="item" v-for="r in estimate.rows.filter(x=>amount(x)!==null&&amount(x)>0)" :key="r.code"><span><strong>{{r.name}}</strong><small>{{r.code}} · {{f(r.months)}} ماه سابقه<template v-if="r.receiptEstimate!==null"> · برآورد رسید ماه {{f(r.receiptEstimate)}} {{r.unit}}</template></small></span><b>{{f(amount(r))}} {{r.unit}}</b></div>
  </template>
  <p v-if="estimate.excludedFractional">ردیف با مقدار غیرصحیح در واحد شمارشی: {{f(estimate.excludedFractional)}}؛ در هدف منظور نشده است.</p>
 </template>
 </section>
</template>
<style scoped>
.forecast{background:white;border:2px solid #96cbb9;border-radius:16px;padding:14px;margin:12px 0;color:#173b43}.forecast h3{margin:0 0 10px}.forecast p,.forecast small{font-size:.87rem;color:#416564}.summary{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.summary>*{background:#e5f4ed;color:#145344;padding:8px;border-radius:8px}.item{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid #d6e5e3}.item small{display:block}
</style>
