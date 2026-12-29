<script setup>
import {onMounted,ref,onBeforeUnmount} from 'vue'
const props=defineProps({orderId:{type:String,required:true}})
const result=ref(null),busy=ref(false),failed=ref(false)
function hoursText(hours){const minutes=Math.round(hours*60),h=Math.floor(minutes/60),m=minutes%60,f=n=>n.toLocaleString('fa-IR');return (h?f(h)+' ساعت':'')+(h&&m?' و ':'')+(m||!h?f(m)+' دقیقه':'')}
let active=true
async function load(){
 if(busy.value)return
 busy.value=true;failed.value=false
 try{const x=await $fetch('/api/order-readiness',{query:{id:props.orderId},cache:'no-store',retry:0});if(active)result.value=x}catch{if(active){failed.value=true;result.value=null}}finally{if(active)busy.value=false}
}
onMounted(load);onBeforeUnmount(()=>{active=false;result.value=null})
useVisibleLiveRefresh(async()=>{await load();return !failed.value},{enabled:()=>!busy.value&&result.value?.status!=='cancelled',interval:180000,scopes:['storefront']})
</script>
<template>
 <div class="order-readiness" aria-live="polite">
  <strong>زمان آماده‌سازی</strong>
  <p v-if="busy">در حال بررسی برنامه تولید…</p>
  <p v-else-if="failed">زمان آماده‌سازی در دسترس نیست. <button type="button" class="secondary" @click="load">تلاش دوباره</button></p>
  <p v-else-if="result?.status==='estimated'">برآورد آمادگی: <bdi>{{result.earliestDate}}</bdi> · {{result.calendarDays===0?'امروز':result.calendarDays+' روز تقویمی دیگر'}}. این برآورد با موجودی و برنامه جاری محاسبه شده، قطعی نیست و زمان ارسال به آن اضافه می‌شود.</p>
  <p v-else-if="result?.status==='cancelled'">درخواست لغو شده است.</p>
  <p v-else-if="result?.historical||result?.historicalLines?.some(l=>l.estimate)">برآورد زمان تولید در ادامه آمده است؛ زمان آماده‌سازی نهایی پس از بررسی موجودی و برنامه اعلام می‌شود.</p><p v-else>زمان آماده‌سازی هنوز قابل تعیین نیست؛ بررسی موجودی، ظرفیت و سوابق معتبر این کالا لازم است.</p>
  <p v-if="result?.historical?.confidence==='single-observation'" class="low-confidence">اطمینان پایین: این برآورد فقط بر اساس یک روز معتبر ثبت تولید برای مدل یا هر جزء است.</p><p v-if="result?.historical?.kind==='component-only'"><template v-if="result.historical.packingSecondsPerUnit!=null">ساخت دو جزء منطبق حدود {{hoursText(result.historical.componentHours)}} و بسته‌بندی اعلامی {{result.historical.packingSecondsPerUnit.toLocaleString('fa-IR')}} ثانیه برای هر ست؛ جمع برآورد بخش‌های دارای داده حدود {{hoursText(result.historical.hours)}}. زمان سایر مراحل تکمیل، موجودی و صف هنوز بررسی نشده است.</template><template v-else>برآورد زمان ساخت دو جزء منطبق: حدود {{hoursText(result.historical.hours)}}. زمان تکمیل و بسته‌بندی ست نامعلوم است.</template> موعد تحویل نیست.</p><p v-else-if="result?.historical&&result.historical.hours==null">فقط برآورد زمان تولید از سوابق همان مدل: حدود {{result.historical.workdays}} روز کاری (بدون لحاظ موجودی آزاد و سفارش‌های باز). وعده تحویل نیست.</p>
  <p v-if="result?.historical?.hours!=null&&result.historical.kind!=='component-only'">{{result.historical.hourMethod==='usual-day-estimate'?'برآورد تقریبی زمان تولید از میانگین روزانه همان مدل و مدت معمول روز کاری (نه زمان واقعی ثبت‌شده)':'برآورد زمان تولید کل تعداد از سوابق همان مدل و زمان مفید تطبیق‌شده'}}: حدود {{hoursText(result.historical.hours)}}؛ موجودی و صف سفارش در این برآورد لحاظ نشده و موعد تحویل نیست.</p><p v-else-if="result?.status==='estimated'||result?.historical&&result.historical.hours==null">زمان دقیق به ساعت هنوز قابل محاسبه نیست؛ مدت مفید همان کالا و نرخ ساعتی تأییدشده لازم است.</p>
  <template v-if="result?.historicalLines?.length">
   <p>برآورد جداگانه هر کالا (سوابق همان مدل؛ نه زمان تحویل):</p>
   <div v-for="(line,i) in result.historicalLines" :key="i"><strong>{{line.name}} · {{line.quantity}} {{line.unit}}</strong><p v-if="line.estimate?.confidence==='single-observation'" class="low-confidence">اطمینان پایین: تنها یک روز معتبر ثبت تولید.</p><p v-if="line.estimate?.kind==='component-only'"><template v-if="line.estimate.packingSecondsPerUnit!=null">ساخت اجزای منطبق حدود {{hoursText(line.estimate.componentHours)}}، بسته‌بندی اعلامی {{line.estimate.packingSecondsPerUnit.toLocaleString('fa-IR')}} ثانیه برای هر ست؛ جمع حدود {{hoursText(line.estimate.hours)}}. زمان سایر مراحل تکمیل ست هنوز مشخص نیست.</template><template v-else>حدود {{hoursText(line.estimate.hours)}} زمان ساخت اجزای منطبق؛ تکمیل و بسته‌بندی خود ست نامعلوم است.</template></p><p v-else-if="line.estimate?.hours!=null">حدود {{hoursText(line.estimate.hours)}} زمان تولید تاریخی؛ {{line.estimate.hourMethod==='usual-day-estimate'?'مدت معمول روز کاری':'زمان مفید تطبیق‌شده'}}.</p><p v-else-if="line.estimate">حدود {{line.estimate.workdays}} روز کاری تاریخی؛ ساعت نامعلوم.</p><p v-else>برای این مدل سابقه کافی جهت تعیین زمان موجود نیست.</p></div>
   <p v-if="result.sequentialHours!=null">جمع زمان تقریبی تولید در فرض انجام پشت‌سرهم: {{hoursText(result.sequentialHours)}}. ظرفیت آزاد، تولید موازی و صف سفارش مشخص نشده؛ این موعد تحویل نیست.</p>
   <p v-else-if="result.partialWorkHours!=null">بخش‌های دارای داده حدود {{hoursText(result.partialWorkHours)}} زمان تولید در فرض انجام پشت‌سرهم؛ زمان تکمیل و آماده‌سازی نهایی نیازمند بررسی است. موعد تحویل نیست.</p>
  </template>
  
 </div>
</template>
<style scoped>
.order-readiness{border:1px solid #d5e5e8;border-radius:10px;padding:.65rem;margin:.75rem 0;background:#f7faf9}.order-readiness p{margin:.4rem 0;line-height:1.75}.order-readiness button{min-height:44px}.order-readiness .low-confidence{font-weight:600;color:#805000}
</style>
