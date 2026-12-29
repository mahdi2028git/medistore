<script setup>
import {computed,ref} from 'vue'
const props=defineProps({timeline:Object,month:String,shop:String,day:String,busy:Boolean,error:String})
const format=n=>n===null||n===undefined||n===''?'—':typeof n==='number'?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(n):String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const current=computed(()=>props.timeline?.historical??{})
const orderRows=computed(()=>(current.value.orders??[]).filter(r=>r.order_date===props.day))
const scope=ref('day')
const model=computed(()=>props.timeline?.productionReports)
const visible=computed(()=>(model.value?.rows??[]).filter(r=>scope.value==='month'||r.date===props.day))
const stageName={cut:'برش',intermediate:'محصول نیمه‌ساخته',finished:'محصول ساخته‌شده',other:'مرحله دیگر'}
const stateName={recorded:'رسید ثبت‌شده',registered:'ثبت‌شده',approved:'تأییدشده',pending:'در انتظار تأیید',rejected:'ردشده',unknown:'نامشخص'}
const sourceName={history:'سوابق تولید',website:'سایت',inbox:'فرم گزارش',google:'فرم گزارش'}
</script>
<template>
 <section class="timeline" dir="rtl" aria-label="گزارش‌های تولید">
  <header><div><h3>گزارش‌های تولید</h3><p>کارگاه {{format(shop)}} · {{format(month)}}</p></div><label>نمایش <select v-model="scope"><option value="day">روز انتخابی</option><option value="month">کل ماه</option></select></label></header>
  <p v-if="busy" role="status">در حال دریافت گزارش‌ها…</p>
  <p v-else-if="error" class="notice" role="alert">{{error}}</p>
  <template v-else-if="timeline">
    <p v-if="!visible.length" class="notice">گزارشی برای این بازه در دسترس نیست.</p>
    <p v-if="model?.truncated||model?.invalid" class="notice">اطلاعات ناقص است. نبود گزارش به معنی تولید صفر نیست.</p>
    <div v-if="visible.length" class="report-table" role="table" aria-label="گزارش‌های تولید">
     <div class="table-head" role="row"><span role="columnheader">تاریخ</span><span role="columnheader">محصول</span><span role="columnheader">مرحله</span><span role="columnheader">تعداد</span><span role="columnheader">وضعیت</span><span role="columnheader">جزئیات</span></div>
     <div v-for="r in visible" :key="r.id" class="report-line" role="row">
      <span role="cell"><bdi dir="ltr">{{format(r.date)}}</bdi></span>
      <span role="cell"><strong>{{r.name||r.code}}</strong><small>کد {{format(r.code)}}</small></span>
      <span role="cell">{{stageName[r.businessStage||r.stage]||stageName.other}}<small v-if="r.stage==='other'&&r.stageLabel">{{r.stageLabel}}</small></span>
      <span role="cell"><strong>{{format(r.quantity)}} {{r.unit}}</strong></span>
      <span role="cell"><span :class="['badge',r.status]">{{stateName[r.status]||stateName.unknown}}</span><small v-if="r.requiresReconciliation">نیازمند تطبیق؛ جمع نشده</small></span>
      <details role="cell"><summary>جزئیات</summary><div class="detail-body"><p>منبع ثبت: {{sourceName[r.source]||'گزارش تولید'}}</p><p v-if="r.sourceUnit&&r.sourceUnit!==r.unit">واحد اصلی: {{r.sourceUnit}}</p><p v-if="r.orderNumber">شماره سفارش: {{format(r.orderNumber)}}</p><p v-if="r.receiptNumber">شماره رسید: {{format(r.receiptNumber)}}</p><p v-if="r.receiptDate&&r.receiptDate!==r.date">تاریخ رسید انبار: {{format(r.receiptDate)}}</p><p v-if="r.netMeters!==null">مصرف بدون ضایعات: {{format(r.netMeters)}} متر</p><p v-if="r.wasteMeters!==null">ضایعات: {{format(r.wasteMeters)}} متر</p><p v-if="r.cutLengthMeters!==null">طول قد: {{format(r.cutLengthMeters)}} متر</p><p v-if="r.cutLengths!==null">تعداد قد: {{format(r.cutLengths)}}</p><p v-if="r.rollCount!==null">تعداد طاقه: {{format(r.rollCount)}}</p></div></details>
     </div>
    </div>
    <details class="orders">
     <summary>سفارش‌های تولید روز {{format(day)}} <span>{{orderRows.length?format(orderRows.length):'—'}}</span></summary>
     <p>این مقدار سفارش است، نه تولید انجام‌شده.</p>
     <p v-if="!orderRows.length">سفارشی برای این روز در دسترس نیست.</p>
     <div v-for="r in orderRows" :key="r.event_id" class="order-row"><span><strong>{{r.product_name||r.product_code}}</strong><small>سفارش {{format(r.order_number)}} · {{r.stage}}</small></span><b>{{format(r.requested_quantity)}} {{r.display_unit}}</b></div>
    </details>
  </template>
 </section>
</template>
<style scoped>
.timeline{border:1px solid #d5e7e2;background:#fff;border-radius:20px;margin:12px 0;padding:14px;color:#234c49;line-height:1.75}.timeline header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.timeline h3,.timeline p{margin:2px 0 7px}.timeline h3{font-size:1.14rem}.timeline p{font-size:.82rem;color:#54716d}.timeline label{display:flex;align-items:center;gap:6px}.timeline select{border:1px solid #bad6ca;padding:8px;border-radius:9px;font:inherit;background:white}.notice{padding:9px 10px;background:#fff5df;color:#865d1d!important;border-radius:10px;font-size:.8rem;margin:10px 0!important}.report-table{overflow:auto;border:1px solid #dcebe6;border-radius:12px;margin:10px 0}.table-head,.report-line{display:grid;grid-template-columns:110px minmax(160px,1.4fr) minmax(105px,1fr) minmax(88px,1fr) minmax(115px,1fr) 85px;gap:8px;align-items:center;min-width:720px;padding:8px;font-size:.82rem;border-bottom:1px solid #e4eee9}.table-head{font-weight:bold;background:#edf7f3}.report-line{background:#fff}.report-line:nth-child(odd){background:#f8fbfa}.report-line small,.order-row small{display:block;color:#64817b}.report-line details{max-width:160px}.report-line summary,.orders summary{cursor:pointer;color:#166856;font-weight:700}.detail-body{padding:5px;border-radius:8px;background:#f1f8f5;overflow-wrap:anywhere;min-width:140px}.badge{display:inline-block;background:#e7efef;color:#416c67;font-size:.75rem;padding:3px 7px;border-radius:10px}.badge.approved,.badge.recorded,.badge.registered{background:#dff4e7;color:#146a48}.badge.pending{background:#fff0d3;color:#8b5a08}.badge.rejected{background:#ffe9e8;color:#9e3b38}.orders{background:#f8fbfa;padding:10px;border:1px solid #dcebe6;border-radius:12px;margin-top:12px}.orders summary,.order-row{display:flex;justify-content:space-between;gap:10px}.order-row{border-top:1px solid #dce8e4;padding:6px 0;font-size:.85rem}@media(max-width:600px){.timeline{padding:9px}.table-head{display:none}.report-line{min-width:0;grid-template-columns:1fr 1fr;gap:7px}.report-line>span:nth-child(2){font-size:.9rem}.report-line>span:nth-child(4){text-align:end}.report-line>details{max-width:none}.detail-body{min-width:0}.report-line>span{overflow-wrap:anywhere}}
</style>

