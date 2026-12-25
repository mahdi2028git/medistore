<script setup>
defineProps({evidence:{type:Object,default:null},title:{type:String,default:'جزئیات منابع و نیروی تولید'}})
const f=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:6}).format(n)
</script>
<template>
 <details class="evidence" dir="rtl" open>
  <summary>{{title}}</summary>
  <p v-if="!evidence?.known" class="warn">اطلاعات منابع هنوز کامل یا قابل تأیید نیست؛ مقدار صفر فرض نمی‌شود.</p>
  <template v-else>
   <div class="facts"><span><small>روز کاری تا آخرین کار برنامه‌ریزی‌شده</small><b>{{f(evidence.workdays)}}</b></span><span><small>روزهای دارای کار تولید</small><b>{{f(evidence.scheduledDays)}}</b></span><span><small>آخرین روز برنامه فعلی</small><b>{{evidence.last||'بدون کار تولید'}}</b></span></div>
   <p v-if="!evidence.finishable" class="warn">این سناریو کسری یا کار تخصیص‌نیافته دارد؛ تاریخ بالا زمان اتمام کل سفارش نیست.</p>
   <h4>مواد اولیه و ورودی‌های بدون مسیر ساخت</h4>
   <p v-if="!evidence.materials.length">ورودی خام برای کارهای قابل محاسبه ثبت نشده است؛ لزوماً به معنی نبود نیاز نیست.</p>
   <article v-for="r in evidence.materials" :key="r.warehouse+'|'+r.code+'|'+r.unit"><strong>{{r.name}} · {{r.code}}</strong><small>انبار {{r.warehouse}} · {{r.unit}}</small><div class="facts"><span>نیاز فرمول <b>{{f(r.gross)}}</b></span><span>از موجودی آزاد <b>{{f(r.stockUsed)}}</b></span><span>کسری / نیاز تأمین <b>{{f(r.net)}}</b></span></div></article>
   <h4>محصول، قطعات برش و نیمه‌ساخته</h4>
   <p v-if="!evidence.stages.length">ردیف قابل محاسبه موجود نیست.</p>
   <article v-for="r in evidence.stages" :key="r.warehouse+'|'+r.code+'|'+r.unit+'|'+r.stage"><strong>{{r.name}} · {{r.stage}}</strong><small>{{r.code}} · انبار {{r.warehouse}} · {{r.unit}}</small><div class="facts"><span>نیاز کل <b>{{f(r.gross)}}</b></span><span>موجودی قابل برداشت <b>{{f(r.stockUsed)}}</b></span><span>لازم برای ساخت <b>{{f(r.net)}}</b></span></div></article>
   <h4>ایستگاه و نیروی لازم</h4>
   <p>روز ایستگاه مستقل از تعداد نفر است. برآورد نفر فقط با نرخ فردی تأییدشده و قابل تقسیم انجام می‌شود؛ تعداد افراد آزاد یا جابه‌جایی بین ایستگاه‌ها را تضمین نمی‌کند.</p>
   <article v-for="r in evidence.resources" :key="r.resource+'|'+r.stage"><strong>{{r.resource}} · {{r.stage}}</strong><small>{{r.first}} تا {{r.last}}</small><div class="facts"><span>روز ایستگاه <b>{{f(r.resourceDays)}}</b></span><span>حداقل برآورد نفر در پرتراکم‌ترین روز <b>{{f(r.crewRequired)}}</b></span></div><small v-for="p in r.products" :key="p.code+'|'+p.unit">{{p.name}}: {{f(p.quantity)}} {{p.unit}}</small></article>
   <p v-if="evidence.shortages?.length||evidence.unallocated?.length" class="warn">ردیف کسری مواد/مسیر: {{f(evidence.shortages?.length)}} · ردیف کار تخصیص‌نیافته: {{f(evidence.unallocated?.length)}}</p>
  </template>
 </details>
</template>
<style scoped>
.evidence{border:1px solid #d5e5e3;border-radius:12px;padding:12px;margin:12px 0;background:#f8fbfa;color:#173b43}.evidence summary{font-weight:800;cursor:pointer}.evidence article{border-bottom:1px solid #d9e8e4;padding:8px 0}.evidence small{display:block;color:#567272}.facts{display:flex;flex-wrap:wrap;gap:8px;margin:7px 0}.facts span{background:#edf5f2;border-radius:8px;padding:6px;min-width:100px;flex:1}.facts b{display:block;color:#176951}.warn{background:#fff3dc;color:#82500c;padding:8px;border-radius:8px}.evidence h4{margin:12px 0 5px}
</style>
