<script setup>
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {useSabaManagerNavigationScope} from '../composables/useSabaManagerNavigationScope.js'
const navScope=useSabaManagerNavigationScope()
import {computed,ref,onMounted,watch} from 'vue'
import {tehranToday} from '../shared/saba-survey.mjs'
import {hypotheticalHours,parallelTiming} from '../shared/saba-hourly-capacity.mjs'
definePageMeta({path:'/dashboard/saba-hourly-capacity'})
useHead({title:'ظرفیت ساعتی تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),shop=ref(route.query.workshop==='2'?'2':'1'),month=ref(typeof route.query.month==='string'?route.query.month:tehranToday().slice(0,7)),code=ref(typeof route.query.code==='string'?route.query.code:''),unit=ref(['ست','عدد','قطعه','برش'].includes(route.query.unit)?route.query.unit:'ست'),stage=ref('finished')
const state=ref('checking'),goods=ref([]),busy=ref(false),error=ref(''),data=ref(null),qty=ref(''),assumedMinutes=ref(''),edit=ref({})
const normalSource=ref(''),normalConfirmed=ref(false)
const readyCut=ref(false),efficiency=ref(''),scenarioSource=ref(''),scenarioConfirmed=ref(false)
const stageKeys=['cut','elastic','sewing','packing'],labels={cut:'برش',elastic:'کش‌دوزی',sewing:'دوخت',packing:'بسته‌بندی'}
const stages=ref(stageKeys.map(stage=>({stage,seconds:'',resources:''})))
const selectedStages=computed(()=>stages.value.filter(s=>!readyCut.value||s.stage!=='cut'))
const scenarioInput=computed(()=>({quantity:Number(qty.value),readyCut:readyCut.value,efficiency:efficiency.value===''?null:Number(efficiency.value),stages:selectedStages.value.map(s=>({stage:s.stage,seconds:Number(s.seconds),resources:Number(s.resources)}))}))
const timing=computed(()=>parallelTiming(scenarioInput.value))
const illustrative=computed(()=>hypotheticalHours(Number(qty.value),data.value?.evidence?.summary?.mean,Number(assumedMinutes.value)))
const empiricalHours=computed(()=>data.value?.evidence?.matched?.rate&&Number(qty.value)>0?Number(qty.value)/data.value.evidence.matched.rate:null)
const display=n=>n==null?'نامعلوم':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n)
const q=()=>({workshop:shop.value,month:month.value,code:code.value,unit:unit.value,stage:stage.value})
let epoch=0
async function initialize(){
 state.value='checking'
 try{const x=await $fetch('/api/admin/saba-hourly-capacity',{query:{workshop:shop.value,month:month.value,catalog:'1'},cache:'no-store',retry:0});if(x?.canManage!==true){state.value='denied';return}goods.value=x.rows||[];state.value='ready'
  if(code.value)await load()
 }catch(e){const status=e.statusCode||e.response?.status;state.value=status===401||status===403?'denied':'error'}
}
onMounted(initialize)
const displayGoods=computed(()=>goods.value.filter(g=>String(g.shop)===shop.value||g.kind==='برش و اقلام میانی'))
const productQuery=ref(''),selectedGood=computed(()=>displayGoods.value.find(g=>String(g.code)===String(code.value))),productOptions=computed(()=>rankProducts(displayGoods.value,productQuery.value,{retain:g=>g.code===code.value}))
function setProduct(item){const g=displayGoods.value.find(x=>String(x.code)===String(item.code));if(!g)return;code.value=String(g.code);productQuery.value='';if(g.basis)unit.value=g.basis}
watch(shop,async()=>{if(state.value!=='ready')return;try{const x=await $fetch('/api/admin/saba-hourly-capacity',{query:{workshop:shop.value,month:month.value,catalog:'1'},cache:'no-store',retry:0});if(x.shop===shop.value)goods.value=x.rows||[]}catch{goods.value=[]}})
watch([shop,month,code,unit,stage],()=>{epoch++;data.value=null;edit.value={};error.value='';scenarioConfirmed.value=false;normalConfirmed.value=false;assumedMinutes.value='';normalSource.value='';resetScenario()})
function resetScenario(){readyCut.value=false;efficiency.value='';scenarioSource.value='';stages.value=stageKeys.map(stage=>({stage,seconds:'',resources:''}))}
function applyScenario(s){
 resetScenario()
 if(!s)return
 readyCut.value=s.readyCut;efficiency.value=s.efficiency??'';scenarioSource.value=s.source||''
 for(const row of stages.value){const x=s.stages?.find(r=>r.stage===row.stage);if(x){row.seconds=x.seconds;row.resources=x.resources}}
}
async function load(body=null){
 if(busy.value||!selectedGood.value||!/^\d{7}$/.test(code.value))return
 const id=++epoch;busy.value=true;error.value=''
 try{const x=await $fetch('/api/admin/saba-hourly-capacity',{query:q(),...(body?{method:'POST',body}:{}),cache:'no-store',retry:0})
  if(id!==epoch)return
  data.value=x;edit.value=Object.fromEntries(x.evidence.summary.rows.map(r=>{const o=x.evidence.observations.find(s=>s.date===r.date);return [r.date,{minutes:o?.minutes??'',source:o?.source??'',confirmed:false,changed:o?.quantity!==undefined&&o.quantity!==r.quantity}]}))
  if(!body){applyScenario(x.scenario);assumedMinutes.value=x.normalDay?.minutes??'';normalSource.value=x.normalDay?.source||'';normalConfirmed.value=false}
  if(body?.action==='normal-day')normalConfirmed.value=false
 }catch(e){if(id===epoch)error.value=e.data?.statusMessage||'داده‌ها دریافت یا ذخیره نشدند.'}finally{busy.value=false}
}
function saveObservation(row){const x=edit.value[row.date];if(!x?.confirmed)return;load({action:'observation',date:row.date,quantity:row.quantity,minutes:Number(x.minutes),source:x.source,confirmed:true})}
function sample(){
 if(code.value!=='4010001'||shop.value!=='1'||unit.value!=='ست')return
 readyCut.value=true;qty.value=200;efficiency.value='';scenarioSource.value='زمان تقریبی اعلام‌شده؛ برش آماده و حالت فرضی یک ایستگاه برای هر مرحله'
 stages.value=stageKeys.map(stage=>({stage,seconds:{elastic:25,sewing:30,packing:45}[stage]??'',resources:stage==='cut'?'':1}));scenarioConfirmed.value=false
}
function saveNormal(){if(!normalConfirmed.value)return;load({action:'normal-day',minutes:Number(assumedMinutes.value),source:normalSource.value,confirmed:true})}
function saveScenario(){if(!timing.value||!scenarioConfirmed.value)return;load({action:'scenario',...scenarioInput.value,source:scenarioSource.value,confirmed:true})}
</script>
<template>
 <main dir="rtl" class="hourly-page">
  <SabaManagerNav :scope="navScope"/>
  <h1>ظرفیت واقعی و اسمی ساعتی</h1>
  <p v-if="state==='checking'">بررسی دسترسی…</p><p v-else-if="state==='error'">اطلاعات دریافت نشد. <button @click="initialize">تلاش دوباره</button></p><p v-else-if="state!=='ready'">دسترسی مدیر تولید لازم است.</p>
  <template v-else>
   <div class="grid"><label>کارگاه<select v-model="shop"><option value="1">۱</option><option value="2">۲</option></select></label><label>ماه برنامه<input v-model.trim="month" dir="ltr" placeholder="1405/10"></label><SabaSearchCombobox id="hourly-product" :query="productQuery" :selected-code="selectedGood?String(code):''" :selected-name="selectedGood?.name||''" :options="productOptions.map(g=>({code:String(g.code),name:g.name,unit:g.basis||g.unit}))" label="کالا" placeholder="نام، کد یا مدل کالا" preserve-selection-on-query :disabled="busy" @query="productQuery=$event" @select="setProduct" @clear="code=''"/><label>واحد<select v-model="unit"><option>ست</option><option>عدد</option><option>قطعه</option><option>برش</option></select></label><label>مرحله رسید<select v-model="stage"><option value="finished">محصول نهایی</option><option value="intermediate">نیمه‌ساخته</option><option value="cut">برش</option></select></label></div>
   <button type="button" :disabled="busy||!selectedGood||!/^\d{7}$/.test(code)" @click="load()">دریافت سوابق دقیق کالا</button><p v-if="error" role="alert">{{error}}</p>
   <template v-if="data">
    <section><h2>ظرفیت واقعی تحقق‌یافته (ثبت‌شده)</h2><p>سه ماه قبل، فقط رسید همان کد/واحد/مرحله در روزهای کاری؛ روزهای بدون ثبت، صفر فرض نمی‌شوند.</p>
     <div class="grid"><div>مجموع رسید: {{display(data.evidence.summary.quantity)}} {{unit}}</div><div>روزهای دارای ثبت: {{display(data.evidence.summary.days)}}</div><div>میانگین روزانه: {{display(data.evidence.summary.mean)}}</div><div>کمترین / بیشترین: {{display(data.evidence.summary.minimum)}} / {{display(data.evidence.summary.maximum)}}</div><div>میانگین نیمه پایین: {{display(data.evidence.summary.lowerMean)}}</div><div>نرخ ساعتی واقعی: {{display(data.evidence.matched.rate)}} {{unit}}/ساعت · روز با زمان تأییدشده {{display(data.evidence.matched.matched)}}</div></div>
     <p>برای نرخ ساعتیِ معتبر، دقیقهٔ مفید همان کالا و مرحله را برای حداقل دو روز از گزارش شیفت وارد کنید؛ زمان استراحت، توقف برق، و کار روی مدل دیگر را حساب نکنید. اگر رسید یکجا ثبت شده، ابتدا روز واقعی را تطبیق دهید.</p>
     <div v-for="r in data.evidence.summary.rows" :key="r.date" class="evidence-row"><strong>{{r.date}} · {{display(r.quantity)}} {{unit}}</strong><label>دقیقه مفید<input v-model.number="edit[r.date].minutes" type="number" min="1" max="1440" step="1"></label><label>مرجع زمان<input v-model.trim="edit[r.date].source" maxlength="240" placeholder="مثلاً گزارش سرپرست"></label><label class="check"><input v-model="edit[r.date].confirmed" type="checkbox"> زمان و مقدار همان روز را تطبیق دادم.</label><button :disabled="busy||!edit[r.date].confirmed" @click="saveObservation(r)">ذخیره زمان</button><small v-if="edit[r.date].changed">رسید تغییر کرده؛ دوباره بررسی شود.</small></div>
     <p v-if="!data.evidence.summary.rows.length">رسید معتبر این کالا در سه ماه قبل موجود نیست.</p>
    </section>
    <section><h2>برآورد زمان برای تعداد سفارش</h2><label>تعداد<input v-model.number="qty" type="number" min="1" step="1"></label><p v-if="empiricalHours!==null">برآورد تاریخی با زمان‌های مفید تطبیق‌شده: {{display(empiricalHours)}} ساعت تولید. موعد تحویل نیست.</p><p v-else>زمان ساعتی واقعی نیازمند زمان مفید ثبت‌شده است.</p><label>دقیقه مفید روز معمول (برای برآورد، نه زمان واقعی هر روز)<input v-model.number="assumedMinutes" type="number" min="1" max="1440" step="1"></label><p v-if="illustrative">برآورد بر اساس میانگین روزانه و مدت معمول انتخابی: {{display(illustrative.perHour)}} {{unit}}/ساعت، حدود {{display(illustrative.hours)}} ساعت. موجودی، صف سفارش و زمان واقعی تأیید نشده است.</p><p v-if="data.normalDay">تنظیم ثبت‌شده این کارگاه: {{display(data.normalDay.minutes/60)}} ساعت مفید روز معمول · {{data.normalDay.source}}</p><label>مرجع مدت معمول<input v-model.trim="normalSource" maxlength="240"></label><label class="check"><input v-model="normalConfirmed" type="checkbox"> مدت معمول این کارگاه را بررسی کردم؛ ثبت هر روز تاریخی جداست.</label><button :disabled="busy||!normalConfirmed" @click="saveNormal">ذخیره مدت معمول کارگاه</button></section>
    <section><h2>ظرفیت اسمی · مراحل موازی</h2><p>زمان هر واحد، تعداد ایستگاه مستقل و درصد زمان مفید را خودتان وارد کنید. ظرفیت اسمی بر اساس کندترین مرحله است، نه جمع ساده زمان‌ها؛ بدون بهره‌وری تأییدشده، نرخ واقعی از این سناریو به‌دست نمی‌آید.</p>
     <button v-if="code==='4010001'&&shop==='1'&&unit==='ست'" type="button" class="secondary" @click="sample">نمونه اعلام‌شده: ۲۰۰ ست، برش آماده، یک ایستگاه فرضی</button>
     <label class="check"><input v-model="readyCut" type="checkbox"> فرض سناریو: برش آماده است (تأیید موجودی نیست).</label><div v-for="r in selectedStages" :key="r.stage" class="grid stage"><strong>{{labels[r.stage]}}</strong><label>ثانیه هر واحد<input v-model.number="r.seconds" type="number" min="0.1" max="86400" step="0.1"></label><label>ایستگاه موازی<input v-model.number="r.resources" type="number" min="1" max="100" step="1"></label></div>
     <label>درصد بهره‌وری مفید فرضی یا اندازه‌گیری‌شده<input v-model.number="efficiency" type="number" min="0.1" max="100" step="0.1" placeholder="بدون مقدار پیش‌فرض"></label>
     <template v-if="timing"><p>ظرفیت اسمی خط: {{display(timing.nominalPerHour)}} {{unit}}/ساعت · معادل سریِ جمع زمان مراحل: {{display(timing.laborEquivalentPerHour)}} {{unit}}/ساعت · زمان نظری موازی: {{display(timing.idealHours)}} ساعت · جمع زمان کار مراحل برای سفارش: {{display(timing.workMinutes)}} دقیقه.</p><p>سناریوی تعدیل‌شده با بهره‌وری واردشده: {{display(timing.adjustedPerHour)}} {{unit}}/ساعت · {{display(timing.adjustedHours)}} ساعت. نه ظرفیت قطعی و نه موعد تحویل.</p></template>
     <label>مرجع زمان‌بندی/فرضیات<input v-model.trim="scenarioSource" maxlength="240"></label><label class="check"><input v-model="scenarioConfirmed" type="checkbox"> این سناریو برای همین مدل است و زمان واقعی یا تعهد تولید نیست.</label><button :disabled="busy||!timing||!scenarioConfirmed" @click="saveScenario">ذخیره سناریوی این کالا</button>
    </section>
   </template>
  </template>
 <SabaManagerNav :scope="navScope" mode="footer"/>
 </main>
</template>
<style scoped>
.hourly-page{max-width:1080px;padding:clamp(12px,3vw,24px);margin:auto;color:#173b43}.hourly-page section,.evidence-row{border:1px solid #d5e5e8;border-radius:12px;padding:12px;margin:12px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px;align-items:end}.hourly-page label{display:grid;gap:4px;margin:.45rem 0}.hourly-page input:not([type=checkbox]),.hourly-page select{width:100%;min-width:0;box-sizing:border-box;min-height:44px;font-size:16px;padding:.4rem}.hourly-page .check{display:flex;align-items:center;gap:6px}.hourly-page button{min-height:44px;padding:.4rem .8rem}.evidence-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.evidence-row>*{flex:1 1 150px;min-width:0}
</style>
