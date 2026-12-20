<script setup>
import {lost,nonElectric,production} from '../shared/saba-pack.mjs'
import {computed,ref,watch} from 'vue'
import {duration,tehranToday} from '../shared/saba-survey.mjs'
import {report,delivery} from '../shared/saba-report.mjs'
const props=defineProps(['data','catalog','visible','shop'])
const rows=computed(()=>report(props.data,props.catalog))
const list=s=>rows.value.filter(r=>r.g.shop===s)
const options=computed(()=>list(Number(props.shop)).filter(r=>r.j))
const index=ref(0),qty=ref(''),start=ref(props.data.start),end=ref(''),costs=ref(['','','','',''])
const selected=computed(()=>options.value[index.value])
watch(()=>props.data.start,x=>start.value=x)
watch(()=>[props.shop,selected.value?.g.code,selected.value?.j?.variant],(a,b)=>{
 if(a[0]!==b[0])index.value=0
 if(a.some((x,i)=>x!==b[i]))costs.value=['','','','','']
})
const quote=computed(()=>delivery(selected.value,start.value,end.value,qty.value,costs.value,props.data.start))
const fmt=n=>n==null?'—':n.toLocaleString('fa-IR',{maximumFractionDigits:2})
const span=x=>x?x.map(fmt).join(' تا '):'—'
const title=r=>[r.g.code,r.g.name,r.j?.variant,r.g.basis].filter(Boolean).join(' · ')
</script>
<template>
<div class="reports" :class="{hiddenReport:!visible}" dir="rtl">
 <section class="quote" v-if="visible">
  <h3>امکان تحویل و هزینهٔ ساخت · کارگاه {{shop}}</h3>
  <p v-if="!options.length">ابتدا یک مدل با کد و واحد تأییدشده برای این کارگاه وارد کنید.</p>
  <template v-else-if="selected">
   <label>مدل<select v-model="index"><option v-for="(r,i) in options" :value="i">{{title(r)}}</option></select></label>
   <label>تعداد سالم<input inputmode="numeric" v-model="qty"></label>
   <label>شروع شمسی<input v-model="start"></label><label>تاریخ شمسی موردنیاز<input v-model="end"></label>
   <p>تا پایان روز کاری موعد به وقت تهران، فقط روزهای تخصیص‌یافته در تقویم بررسی‌شده با توقف برق، با فرض لحاظ بار قبلی و آماده‌سازی در زمان تخصیص. هیچ سفارشی ثبت یا رزرو نمی‌شود.</p>
   <p>سالم واقعی در روز {{fmt(selected.mean)}} · {{fmt(selected.sample.length)}} روز نمونه <span v-if="selected.sample.length">از {{selected.sample[0].date}} تا {{selected.sample.at(-1).date}} · دامنه {{span(selected.range)}}</span> · برآورد روز {{fmt(selected.p?.withPower?.daily)}} · گلوگاه {{selected.p?.bottleneck||'نامشخص'}}</p>
   <p v-if="quote.limit!=null">تعداد قابل تولید تا موعد {{fmt(quote.available)}} {{selected.g.basis}} · کسری {{fmt(quote.shortfall)}} · سقف کل {{fmt(quote.limit)}} · {{quote.possible?'قابل انجام در این سناریو':'ظرفیت کافی نیست'}} · روز کاری لازم {{fmt(quote.needed)}} · اولین تاریخ برآوردی تکمیل کل {{quote.finish||'نیازمند ظرفیت یا ادامهٔ تقویم'}}</p>
   <p v-else>نیازمند تعداد، تاریخ‌های داخل تقویم و ظرفیت معتبر با توقف برق</p>
   <p v-if="selected.g.basis==='ست'">سقف بسته تا موعد در صورت تکمیل بسته‌بندی · {{fmt(production({unit:'ست',packSize:selected.j.packSize,good:quote.limit}).limit)}} · اندازهٔ بسته را در مدل و ظرفیت تأیید کنید. این عدد ثبت واقعی نیست.</p>
   <p>فرض هزینهٔ ساخت هر واحد سالم به ریال · ضایعات منظورشده در مواد را دوباره وارد نکنید.</p>
   <label v-for="(name,i) in ['مواد','دستمزد','سربار','بسته‌بندی','ضایعات اضافی']">{{name}}<input v-model="costs[i]" inputmode="numeric"></label>
   <b>{{quote.total==null?'هزینه ناقص · تعداد و پنج مبلغ صحیح لازم است':'واحد '+fmt(quote.unit)+' · کل '+fmt(quote.total)+' ریال'}}</b>
  </template>
 </section>
 <section class="group" v-for="s in [1,2]" :key="s">
  <h2>گزارش تولید · کارگاه {{fmt(s)}}</h2>
  <p>چاپ {{tehranToday()}} · شروع هفته {{data.start}} و ماه همان تاریخ · عملکرد کل دفتر نهایی · — یعنی داده کافی نیست.</p>
  <p>روز تعطیل یا بدون ثبت حذف می‌شود. صفر ثبت‌شده در نمونه می‌ماند. میانگین و دامنه فقط از روزهای مشابه بدون توقف برق است. دامنهٔ ماه، تکرار دو کران روزانه تا سقف فنی با برق در روزهای تخصیص‌یافته است. ظرفیت‌ها را جمع نزنید.</p>
  <div class="scroll"><table>
   <thead><tr><th>کد، مدل و واحد</th><th>تعداد روز نمونه و بازهٔ شمسی</th><th>سالم واقعی در روز · میانگین</th><th>کمینه تا بیشینه روز</th><th>برآورد روز / هفته / ماه با توقف برق</th><th>دامنه ماه برآوردی</th><th>گلوگاه و اقدام پیشنهادی</th></tr></thead>
   <tbody><tr v-for="r in list(s)" class="model">
    <td>{{title(r)}}</td><td>{{fmt(r.sample.length)}}<br>{{r.sample[0]?.date}} {{r.sample.length>1?' تا '+r.sample.at(-1).date:''}}</td>
    <td>{{fmt(r.mean)}}</td><td>{{r.sample.length===1?'یک نمونه':span(r.range)}}</td>
    <td v-if="r.p?.withPower">{{[r.p.withPower.daily,r.p.withPower.weekly,r.p.withPower.monthly].map(fmt).join(' / ')}} · {{fmt(r.p.days)}} روز · {{r.sample.length?'نمونه':'فرض سرپرست'}}</td><td v-else>داده کافی نیست</td>
    <td>{{span(r.monthly)}}</td><td>{{r.p?[r.p.bottleneck,...r.p.tips].join(' · '):r.reason||'تقویم، مراحل و نمونه را ثبت کنید.'}}</td>
   </tr></tbody>
  </table></div>
  <h3>روزهای نهایی و جزئیات شیفت · زمان به دقیقه</h3>
  <div class="scroll"><table>
   <thead><tr><th>تاریخ شمسی</th><th>کالا</th><th>سالم</th><th>ضایعات</th><th>دوباره‌کاری</th><th>سقف ست از اجزا · اندازه / سقف بسته · بسته واقعی · ست قابل عرضه</th><th>شیفت، مرحله، کار، علت، توقف غیربرقی و اتلاف برق</th></tr></thead>
   <tbody v-for="r in list(s)"><tr v-for="a in r.actual" class="output">
    <td>{{a.date}}</td><td>{{title(r)}}</td><td>{{fmt(a.good)}}</td><td>{{fmt(a.waste)}}</td><td>{{fmt(a.rework)}}</td><td><template v-if="a.unit==='ست'">{{fmt(production(a).ceiling)}} · {{fmt(a.packSize)}} / {{fmt(production(a).limit)}} · {{fmt(a.packed)}} · {{fmt(production(a).available)}}<div v-for="c in a.components">{{c.name}} {{fmt(c.good)}} ÷ {{fmt(c.perSet)}}</div></template></td>
    <td><div v-for="l in r.j.logs.filter(l=>l.date===a.date)">{{l.shift}} · {{l.stage}} · کار {{fmt(l.minutes)}} · {{l.cause==='برق'?'':l.cause}} · غیربرقی {{fmt(nonElectric(l))}} · برق {{fmt(lost(l))}}</div><span v-if="!r.j.logs.some(l=>l.date===a.date)">—</span></td>
   </tr></tbody>
  </table></div>
 </section>
</div>
</template>
<style scoped>
.reports{max-width:100%;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;min-width:800px;font-size:13px}th,td{border:1px solid #91aaa8;padding:6px}th{background:#e2efeb}td:last-child{width:25%}.quote{padding:15px;background:#eef7f4}.quote label{display:inline-grid;max-width:100%;margin:4px}.quote input,.quote select{min-width:0;max-width:100%;box-sizing:border-box}
@media screen{.hiddenReport{display:none}}
@media print{.quote{display:none}.scroll{overflow:visible}table{min-width:0;font-size:9pt}thead{display:table-header-group}tr{break-inside:avoid}.group+.group{break-before:page}h2,h3{break-after:avoid}}
</style>