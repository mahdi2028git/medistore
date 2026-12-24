<script setup>
import {computed} from 'vue'
import {monthDates,solar} from '../shared/saba-survey.mjs'
const props=defineProps({timeline:Object,month:String,shop:String,day:String,busy:Boolean,error:String})
const format=n=>n===null||n===undefined||n===''?'—':typeof n==='number'?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(n):String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const current=computed(()=>props.timeline?.historical??{})
const reports=computed(()=>props.timeline?.received?.reports??[])
const orders=computed(()=>(current.value.orders??[]).filter(r=>r.order_date===props.day))
const receipts=computed(()=>(current.value.receipts??[]).filter(r=>r.receipt_date===props.day))
const fresh=computed(()=>reports.value.filter(r=>r.date===props.day))
const allDates=computed(()=>monthDates(props.month+'/01').map(date=>({date,reports:reports.value.filter(r=>r.date===date)})))
const statusName={pending:'در انتظار تأیید',approved:'تأییدشده',registered:'ثبت مرحله',rejected:'ردشده',unknown:'وضعیت نامعلوم'}
const sourceName={website:'ثبت سایت',inbox:'فرم سایت',google:'فرم گوگل (همگام‌شده)'}
const statusOf=x=>statusName[x.status]||statusName.unknown
const rowName=r=>r.name||r.code
const summaries=rs=>{const counts={};for(const r of rs)counts[r.status]=(counts[r.status]??0)+1;return Object.entries(counts).map(([k,n])=>format(n)+' '+(statusName[k]||statusName.unknown)).join(' · ')}
</script>
<template>
 <section class="timeline" dir="rtl" aria-label="رویدادهای واقعی تولید">
  <header><div><h3>رویدادهای روز {{format(day)}}</h3><p>کارگاه {{format(shop)}} · سفارش و رسید سپیدار، گزارش‌های جدید</p></div></header>
  <p v-if="busy" role="status">در حال دریافت رویدادها…</p>
  <p v-else-if="error" class="notice" role="alert">{{error}}</p>
  <template v-else-if="timeline">
   <div class="history-note" v-if="current.ordersAsOf||current.receiptsAsOf">آخرین مقطع منبع سپیدار: {{format(current.receiptsAsOf||current.ordersAsOf)}}. نبود رویداد بعد از این تاریخ به معنی تولید صفر نیست.</div>
   <div class="groups">
    <article>
     <h4>سفارش‌های تولید سپیدار <span>{{orders.length?format(orders.length):'—'}}</span></h4>
     <p>مقدار درخواستی سفارش، نه تولید انجام‌شده.</p>
     <p v-if="!orders.length">{{current.orderSourceAvailable?'سفارشی برای این روز در منبع دریافت نشده است.':'داده روزانه سفارش سپیدار هنوز بارگذاری نشده است.'}}</p>
     <details v-for="r in orders" :key="r.event_id"><summary><span>{{r.product_name||r.product_code}}</span><b>{{format(r.requested_quantity)}} {{r.display_unit}}</b></summary><dl><div><dt>شماره سفارش</dt><dd>{{format(r.order_number)}}</dd></div><div><dt>کد کالا</dt><dd>{{format(r.product_code)}}</dd></div><div><dt>مرحله</dt><dd>{{r.stage}}</dd></div><div><dt>منبع</dt><dd>{{r.source_file}} · ردیف {{format(r.source_row)}}</dd></div></dl></details>
    </article>
    <article>
     <h4>رسیدهای تولید سپیدار <span>{{receipts.length?format(receipts.length):'—'}}</span></h4>
     <p>مقدار رسید در همان مرحله؛ برش خام، اجزای ست و محصول نهایی جدا هستند.</p>
     <p v-if="!receipts.length">{{current.receiptSourceAvailable?'رسیدی برای این روز در منبع دریافت نشده است.':'داده روزانه رسید سپیدار هنوز بارگذاری نشده است.'}}</p>
     <details v-for="r in receipts" :key="r.event_id"><summary><span>{{r.product_name||r.product_code}}</span><b>{{format(r.receipt_quantity)}} {{r.display_unit}}</b></summary><dl><div><dt>شماره رسید</dt><dd>{{format(r.receipt_number)}}</dd></div><div><dt>سفارش مرتبط</dt><dd>{{format(r.order_number)}}</dd></div><div><dt>مرحله</dt><dd>{{r.stage}} {{r.final_equivalent===1?'· محصول نهایی':''}}</dd></div><div><dt>انبار</dt><dd>{{r.warehouse}}</dd></div><div><dt>واحد منبع</dt><dd>{{r.source_unit}}</dd></div><div><dt>منبع</dt><dd>{{r.source_file}} · ردیف {{format(r.source_row)}}</dd></div></dl></details>
    </article>
   </div>
   <p v-if="fresh.length" class="day-reports">گزارش‌های جدید این روز: {{summaries(fresh)}}</p>
   <section class="report-history">
    <h3>گزارش‌های دریافتی کارگاه‌ها</h3>
    <p>کارگاه {{format(shop)}} · ماه {{format(month)}} · ثبت‌های سایت و پاسخ‌های گوگل پس از همگام‌سازی معتبر.</p>
    <p v-if="!timeline.googleSyncEnabled" class="notice">همگام‌سازی جدید گوگل فعال نیست؛ فقط ردیف‌های معتبرِ همگام‌شده قبلی، در صورت وجود، نمایش داده می‌شوند.</p>
    <p v-if="!reports.length" class="notice">هنوز گزارش جدیدی در این ماه دریافت نشده است.</p>
    <p v-if="timeline.received?.truncated||timeline.historical?.truncated||timeline.received?.invalid||timeline.historical?.invalid" class="notice">فهرست کامل نیست؛ بعضی داده‌ها خارج از حد نمایش یا نامعتبر بوده‌اند. نبود ردیف به معنی صفر نیست.</p>
    <div v-for="d in allDates" :key="d.date" :class="['received-day',d.date===day?'chosen':'']">
     <details v-if="d.reports.length"><summary><b>{{format(d.date)}}</b><span>{{summaries(d.reports)}}</span></summary>
      <article v-for="(r,i) in d.reports" :key="i" class="new-report"><header><b>{{sourceName[r.source]||r.source}}</b><span :class="['badge',r.status]">{{statusOf(r)}}</span><small v-if="r.shift">{{r.shift}}</small></header>
       <div v-for="(row,j) in r.rows" :key="j" class="report-row"><strong>{{rowName(row)}} · {{format(row.code)}}</strong><span>{{format(row.quantity)}} {{row.unit}}</span><small v-if="row.station">ایستگاه {{format(row.station)}}</small><small v-if="row.netMeters!==null&&row.netMeters!==undefined">مصرف بدون ضایعات {{format(row.netMeters)}} متر</small><small v-if="row.wasteMeters!==null&&row.wasteMeters!==undefined">ضایعات {{format(row.wasteMeters)}} متر</small><small v-if="row.wasteQuantity!==null&&row.wasteQuantity!==undefined">ضایعات {{format(row.wasteQuantity)}} {{row.unit}}</small><small v-if="row.cutLengthMeters!==null&&row.cutLengthMeters!==undefined">طول قد {{format(row.cutLengthMeters)}} متر</small><small v-if="row.cutLengths!==null&&row.cutLengths!==undefined">تعداد قد {{format(row.cutLengths)}}</small><small v-if="row.rollCount!==null&&row.rollCount!==undefined">تعداد طاقه {{format(row.rollCount)}}</small></div>
      </article>
     </details>
     <div v-else class="empty"><b>{{format(d.date)}}</b><span>—</span></div>
    </div>
    <p>گزارش‌های گوگل و سایت جدا نمایش داده می‌شوند؛ تا تطبیق، دو بار در تولید جمع نمی‌شوند. رسید سپیدار هم گزارش تأیید نهایی بسته‌بندی محسوب نمی‌شود.</p>
   </section>
  </template>
 </section>
</template>
<style scoped>
.timeline{border:1px solid #d5e7e2;background:#fff;border-radius:20px;margin:12px 0;padding:14px;color:#234c49;line-height:1.75}.timeline h3,.timeline h4,.timeline p{margin:2px 0 7px}.timeline h3{font-size:1.14rem}.timeline p{font-size:.8rem;color:#54716d}.history-note,.notice{padding:9px 10px;background:#fff5df;color:#865d1d!important;border-radius:10px;font-size:.8rem;margin:10px 0!important}.groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.groups>article{background:#f5faf8;border:1px solid #dcebe6;padding:10px;border-radius:14px;min-width:0}.groups h4{display:flex;justify-content:space-between;font-size:.92rem}.groups h4 span{background:#dceee8;color:#175d54;border-radius:14px;padding:2px 9px}.timeline details{border-top:1px solid #dce8e4;padding:6px 0;margin-top:3px}.timeline summary{display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer;font-size:.8rem;color:#215e56}.timeline summary span,.timeline summary b{overflow-wrap:anywhere;min-width:0}.timeline dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:6px;background:#fff;border-radius:8px;font-size:.75rem}.timeline dl div{min-width:0}.timeline dd{margin:0;overflow-wrap:anywhere}.timeline dt{color:#64817b}.report-history{margin-top:15px}.received-day{border-bottom:1px solid #e1ece7;padding:2px 5px}.received-day.chosen{background:#e8f5f0;border-radius:8px}.received-day>.empty{display:flex;justify-content:space-between;font-size:.8rem;color:#7c908c;padding:3px 4px}.received-day details{border:0}.received-day summary{font-size:.84rem}.new-report{border:1px solid #dbe8e4;border-radius:12px;padding:9px;margin:7px 0;background:#fff}.new-report header{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:.8rem}.badge{background:#e7efef;color:#416c67;font-size:.75rem;padding:3px 8px;border-radius:10px}.badge.approved{background:#dff4e7;color:#146a48}.badge.pending{background:#fff0d3;color:#8b5a08}.badge.rejected{background:#ffe9e8;color:#9e3b38}.report-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:6px 0;border-bottom:1px solid #edf2ef;font-size:.8rem}.report-row small{color:#64817b}.day-reports{margin-top:10px!important}@media(max-width:600px){.timeline{padding:9px}.groups{grid-template-columns:1fr}.timeline dl{grid-template-columns:1fr 1fr}.timeline summary{gap:4px}}
</style>
