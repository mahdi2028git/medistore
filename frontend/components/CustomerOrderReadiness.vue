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
</script>
<template>
 <div class="order-readiness" aria-live="polite">
  <strong>زمان آماده‌سازی</strong>
  <p v-if="busy">در حال بررسی برنامه تولید…</p>
  <p v-else-if="failed">زمان آماده‌سازی در دسترس نیست. <button type="button" class="secondary" @click="load">تلاش دوباره</button></p>
  <p v-else-if="result?.status==='estimated'">برآورد آمادگی: <bdi>{{result.earliestDate}}</bdi> · {{result.calendarDays===0?'امروز':result.calendarDays+' روز تقویمی دیگر'}}. این برآورد با موجودی و برنامه جاری محاسبه شده، قطعی نیست و زمان ارسال به آن اضافه می‌شود.</p>
  <p v-else-if="result?.status==='cancelled'">درخواست لغو شده است.</p>
  <p v-else>در انتظار بررسی موجودی و ظرفیت تولید؛ زمان آماده‌سازی پس از تعیین برنامه اعلام می‌شود.</p>
  <p v-if="result?.historical">فقط برآورد زمان تولید از سوابق همان مدل: حدود {{result.historical.workdays}} روز کاری (بدون لحاظ موجودی آزاد و سفارش‌های باز). وعده تحویل نیست.</p>
  <p v-if="result?.historical?.hours!=null">{{result.historical.hourMethod==='usual-day-estimate'?'برآورد تقریبی زمان تولید از میانگین روزانه همان مدل و مدت معمول روز کاری (نه زمان واقعی ثبت‌شده)':'برآورد زمان تولید کل تعداد از سوابق همان مدل و زمان مفید تطبیق‌شده'}}: حدود {{hoursText(result.historical.hours)}}؛ موجودی و صف سفارش در این برآورد لحاظ نشده و موعد تحویل نیست.</p><p v-else-if="result?.status==='estimated'||result?.historical">زمان دقیق به ساعت هنوز قابل محاسبه نیست؛ مدت مفید همان کالا و نرخ ساعتی تأییدشده لازم است.</p>
  <button v-if="result?.status!=='cancelled'&&!busy&&!failed" type="button" class="secondary" @click="load">بررسی دوباره زمان</button>
 </div>
</template>
<style scoped>
.order-readiness{border:1px solid #d5e5e8;border-radius:10px;padding:.65rem;margin:.75rem 0;background:#f7faf9}.order-readiness p{margin:.4rem 0;line-height:1.75}.order-readiness button{min-height:44px}
</style>
