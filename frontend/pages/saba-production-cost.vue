<script setup>
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {useSabaManagerNavigationScope} from '../composables/useSabaManagerNavigationScope.js'
const navScope=useSabaManagerNavigationScope()
import {computed,ref,onMounted} from 'vue'
import {costScenario,estimateScenarioTime,scenarioQuantity} from '../shared/saba-production-cost.mjs'
definePageMeta({path:'/dashboard/saba-production-cost'})
useHead({title:'شبیه‌سازی هزینه و زمان تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const products=ref([]),code=ref('3010002'),mode=ref('pack'),quantity=ref('2000'),shift=ref('8'),extra=ref(''),entry=ref(null),rates=ref({}),basis=ref('purchase'),busy=ref(false),error=ref('')
const selected=computed(()=>products.value.find(g=>g.code===code.value))
const productQuery=ref(''),productOptions=computed(()=>rankProducts(products.value,productQuery.value,{retain:g=>g.code===code.value}))
function chooseProduct(g){if(!products.value.some(p=>p.code===g.code))return;productQuery.value='';if(code.value!==g.code){code.value=g.code;productChanged()}}
function clearProduct(){code.value='';productChanged()}
const baseUnits=computed(()=>scenarioQuantity(quantity.value,mode.value,selected.value?.pack))
const digits=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n)
const toman=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(n/10)+' تومان'
const cost=computed(()=>entry.value?.gross?.ready?costScenario(entry.value.gross.materials,rates.value,entry.value.quantity,entry.value.product.pack,extra.value):null)
const time=computed(()=>entry.value?estimateScenarioTime(entry.value.quantity,entry.value.evidence,shift.value):null)
let epoch=0
function invalidate(){epoch++;busy.value=false;entry.value=null;error.value='';extra.value='';rates.value={}}
function productChanged(){invalidate();if(!selected.value?.pack)mode.value='unit'}
function chooseBasis(value){basis.value=value;const defaults=entry.value?.costRates||{};rates.value=Object.fromEntries((entry.value?.gross?.materials||[]).map(m=>[m.code,defaults[m.code]?.[value==='average'?'average':'rate']??'']))}
async function run(){
 if(!baseUnits.value){error.value='تعداد صحیح و بسته معتبر وارد کنید (حداکثر یک میلیون واحد).';return}
 const request=++epoch;busy.value=true;error.value='';entry.value=null;extra.value=''
 try{const x=await $fetch('/api/admin/saba-production-cost',{query:{code:code.value,quantity:quantity.value,mode:mode.value},cache:'no-store',retry:0});if(request!==epoch)return
  if(x?.simulationOnly!==true||x.product?.code!==code.value||x.quantity!==baseUnits.value)throw Error('نتیجه معتبر نیست')
  entry.value=x;chooseBasis('purchase')
 }catch(e){if(request===epoch)error.value=e?.data?.statusMessage||'محاسبه انجام نشد. دوباره تلاش کنید.'}finally{if(request===epoch)busy.value=false}
}
onMounted(async()=>{busy.value=true;try{const x=await $fetch('/api/admin/saba-production-cost',{cache:'no-store',retry:0});products.value=x.products||[];if(!selected.value){code.value=products.value[0]?.code||'';productChanged()}else if(!selected.value.pack)mode.value='unit'}catch(e){error.value=e?.data?.statusMessage||'دریافت فهرست مجاز ممکن نیست.'}finally{busy.value=false}})
</script>
<template>
 <main class="cost-page" dir="rtl">
  <header><h1>شبیه‌سازی هزینه و زمان تولید</h1><p>پیش از پذیرش سفارش، مقدار تولید را آزمایش کنید. این محاسبه سفارش، خرید، رزرو موجودی یا تعهد تحویل ثبت نمی‌کند.</p><SabaManagerNav :scope="navScope"/></header>
  <section class="panel"><div class="inputs">
    <SabaSearchCombobox id="cost-product" :query="productQuery" :selected-code="selected?code:''" :selected-name="selected?.name||''" :options="productOptions.map(p=>({code:p.code,name:p.name+' · کارگاه '+p.shop,unit:p.unit}))" label="کالای تولیدی" placeholder="نام، کد یا مدل کالا" preserve-selection-on-query :disabled="busy" @query="productQuery=$event" @select="chooseProduct" @clear="clearProduct"/>
    <label>واحد مقدار<select v-model="mode" @change="invalidate"><option value="unit">تکی ({{selected?.unit||'عدد'}})</option><option value="pack" :disabled="!selected?.pack">بسته مادر {{selected?.pack? '('+digits(selected.pack)+' '+selected.unit+')':'(نامشخص)'}}</option></select></label>
    <label>مقدار<input v-model="quantity" inputmode="numeric" @input="invalidate" /></label>
    <label>ساعت شیفت فرضی<input v-model="shift" inputmode="decimal" /></label>
   </div><p v-if="baseUnits">مقدار نهایی: <strong>{{digits(baseUnits)}} {{selected?.unit}}</strong> <span v-if="selected?.pack">· هر بسته مادر {{digits(selected.pack)}} {{selected.unit}}</span></p>
   <button type="button" :disabled="busy||!selected||!baseUnits" @click="run">{{busy?'در حال بررسی…':'محاسبه سناریو'}}</button><p v-if="error" role="alert" class="warn">{{error}}</p>
  </section>
  <template v-if="entry">
   <section class="panel"><h2>زمان برآوردی تولید</h2><p v-if="time" class="summary"><strong>{{digits(time.workdays)}} روز کاری</strong> · {{digits(time.hours)}} ساعت <small>({{time.source}})</small></p><p v-else class="warn">سابقه نهایی کافی برای این کالا یافت نشد؛ زمان نامعلوم است.</p>
    <p v-if="time">مبنای سه ماه گذشته: {{digits(time.receiptQuantity)}} {{entry.product.unit}} در {{digits(time.sampleDays)}} روز کاری دارای رسید نهایی، میانگین {{digits(time.receiptMean)}} در روز؛ {{digits(time.rate)}} در ساعت. روزهای بدون رسید، توقف و کارهای دیگر در این میانگین ثبت نشده‌اند.</p>
    <p v-if="time?.lowerWorkdays">برآورد محافظه‌کارانه بر اساس نیمه پایین نمونه: {{digits(time.lowerWorkdays)}} روز کاری؛ بهترین روز ثبت‌شده: {{digits(time.bestWorkdays)}} روز کاری در صورت تکرار. هیچ‌کدام ظرفیت قطعی نیست.</p><details v-if="entry.evidence?.summary?.rows?.length"><summary>تاریخ‌ها و تعداد رسید نهایی مبنا</summary><ul><li v-for="r in entry.evidence.summary.rows" :key="r.date">{{r.date}} · {{digits(r.quantity)}}</li></ul></details>
    <p class="warn">ظرفیت آزاد، مانده قطعی، سفارش‌های هم‌زمان و زمان واقعی مراحل هنوز تأیید نشده‌اند؛ این عدد تاریخ تحویل یا ظرفیت قابل‌تعهد نیست. برای سفارش واقعی پیش‌بررسی مدیر لازم است.</p>
   </section>
   <section class="panel"><h2>مواد و هزینه تولید</h2><p v-if="!entry.gross.ready" class="warn">{{entry.gross.reason}} هزینه و مصرف کامل نامعلوم است.</p>
    <template v-else>
     <p>فرمول {{entry.gross.source}} · {{entry.gross.asOf}} · {{entry.gross.formulas.join('، ')}}. نیاز ناخالص بدون کسر موجودی آزاد و بدون ضایعات اضافی.</p>
     <div v-if="entry.gross.intermediates.length"><h3>نیاز برش و اقلام میانی</h3><div v-for="r in entry.gross.intermediates" :key="r.code" class="line"><span>{{r.name}} · {{r.code}}</span><strong>{{digits(r.quantity)}} {{r.unit}}</strong></div></div>
     <div class="basis"><button type="button" :aria-pressed="basis==='purchase'" @click="chooseBasis('purchase')">آخرین خرید / نرخ تاریخی موجود</button><button type="button" :aria-pressed="basis==='average'" @click="chooseBasis('average')">فی متوسط کاردکس تاریخی</button></div>
     <div v-for="r in cost?.lines||[]" :key="r.code" class="material">
      <strong>{{r.name}} · {{r.code}}</strong><span>نیاز: {{digits(r.quantity)}} {{r.unit}}</span>
      <label>فی هر {{r.unit}} (ریال)<input v-model="rates[r.code]" inputmode="decimal" @input="basis='manual'" placeholder="نامعلوم؛ نرخ واقعی وارد کنید"/></label>
      <small v-if="entry.costRates[r.code]">منبع نرخ تاریخی: {{basis==='average'?'فی متوسط گزارش کاردکس ۱۴۰۵/۱۰/۰۲':entry.costRates[r.code].source+' · '+entry.costRates[r.code].date}}</small>
      <span>هزینه: {{toman(r.amount)}}</span>
     </div>
     <p class="warn">نرخ‌های پیش‌فرض تاریخی هستند، نه پیشنهاد خرید امروز. فی متوسط کاردکس بر اساس مقدار قیمت‌گذاری‌شده است که ممکن است با موجودی فیزیکی یکی نباشد. نرخ‌ها را برای سناریوی فعلی می‌توانید تغییر دهید؛ تغییرات ذخیره نمی‌شوند.</p>
     <p class="summary">مواد مستقیم: <strong>{{toman(cost?.materialTotal)}}</strong></p><p v-if="cost?.materialTotal!=null">هر {{entry.product.unit}} {{toman(cost.costPerUnit)}} <span v-if="entry.product.pack">· هر بسته مادر {{toman(cost.costPerPack)}}</span></p><p v-else>جمع اقلام دارای نرخ: {{toman(cost?.knownMaterialSubtotal)}}؛ کل هزینه مواد به‌دلیل نرخ‌های ناقص نامعلوم است.</p>
     <label>مجموع هزینه دستمزد، سربار و ضایعات اضافی برای این مقدار (ریال؛ اختیاری)<input v-model="extra" inputmode="decimal" placeholder="نامعلوم یا مبلغ برآوردی شما" /></label>
     <p class="summary">کل هزینه سناریو: <strong>{{toman(cost?.total)}}</strong></p><p v-if="cost?.total==null">تا ورود نرخ تمام مواد و هزینه‌های اضافی، مبلغ کل نامعلوم می‌ماند. صفر فقط در صورت تأیید عدم هزینه وارد شود.</p><p v-else>کل هزینه هر {{entry.product.unit}}: {{toman(cost.totalPerUnit)}} · برآورد واردشده، نه مبلغ قطعی.</p>
     <p v-if="entry.historicalFinished" class="reference">مقایسه مستقل: نرخ ثبت‌شده محصول نهایی {{toman(entry.historicalFinished.rate)}} به‌ازای هر {{entry.product.unit}} در {{entry.historicalFinished.date}}، برای این مقدار {{toman(entry.historicalFinished.rate*entry.quantity)}}. {{entry.historicalFinished.source}}. این نرخ تاریخی است و اجزای هزینه آن در منبع تفکیک نشده است.</p>
    </template>
   </section>
  </template>
 <SabaManagerNav :scope="navScope" mode="footer"/>
 </main>
</template>
<style scoped>
.cost-page{max-width:920px;margin:auto;padding:16px;color:#23483d;font-family:inherit}.cost-page header{margin-bottom:18px}.panel{padding:16px;margin:12px 0;border:1px solid #d5e6db;border-radius:12px;background:white}.inputs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.inputs label:first-child{grid-column:1/-1}.cost-page label{display:grid;gap:6px;margin:8px 0}.cost-page select,.cost-page input,.cost-page button{font:inherit;min-height:44px;padding:8px;border:1px solid #a9cab9;border-radius:8px;max-width:100%;box-sizing:border-box}.cost-page input,.cost-page select{width:100%;background:#fff;color:#12382d}.cost-page button{background:#166b54;color:white;cursor:pointer;margin:4px 0}.cost-page button:disabled{opacity:.55;cursor:not-allowed}.cost-page button[aria-pressed=false]{background:#edf5f1;color:#145344}.summary{padding:12px;background:#e5f4ed;border-radius:8px}.warn{background:#fff3dc;color:#82500c;padding:10px;border-radius:8px}.material,.line{display:grid;gap:6px;border-bottom:1px solid #d5e6db;padding:12px 0}.line{grid-template-columns:1fr auto}.basis{display:flex;flex-wrap:wrap;gap:8px}.reference{background:#f5faf8;padding:10px;border-radius:8px}.cost-page a{color:#145344}.cost-page small{color:#47685a}@media(max-width:480px){.inputs{grid-template-columns:1fr}.line{grid-template-columns:1fr}}
</style>
