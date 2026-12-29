<script setup>
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import {targetGrid} from '../shared/saba-target-calendar.mjs'
import {reportNumber,wholeMaterialUnit} from '../shared/saba-operator-report.mjs'
const props=defineProps({showPanelLink:Boolean})
const endpoint='/api/planning/saba-public-operator-report',calendar=ref(null),config=ref(null),shop=ref(''),loading=ref(true),busy=ref(false),error=ref(''),step=ref(1),power=ref(''),receipt=ref(null),pending=ref(null),website=ref('')
const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'],weekdays=['ش','ی','د','س','چ','پ','ج'],steps=['ثبت تولید','مقادیر مصرفی','مرور و ارسال']
const fa=v=>String(v??'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d]),provided=v=>String(v??'').trim()!=='',num=(v,int=false)=>reportNumber(v,int),waste=v=>provided(v)?num(v):0
const grid=computed(()=>calendar.value?targetGrid(calendar.value.today.slice(0,7),[],calendar.value.today):[])
const monthName=computed(()=>calendar.value?months[Number(calendar.value.today.slice(5,7))-1]+' '+fa(calendar.value.today.slice(0,4)):'')
let rowID=0,materialID=0
const blank=()=>({key:++rowID,station:'',stage:'',productCode:'',query:'',quantity:'',formulaKey:'',materials:[],consumables:[],net:'',waste:'',rollCount:'',rollLength:''})
const rows=ref([blank()]),suggestionBusy=ref(false)
let suggestionEpoch=0
const station=r=>config.value?.stations.find(s=>s.code===r.station),product=r=>config.value?.products.find(p=>p.code===r.productCode)
const choice=r=>product(r)?.choices.find(c=>c.station===r.station&&c.stage===r.stage)
const variant=r=>choice(r)?.variants.find(v=>v.key===r.formulaKey)
const matching=r=>rankProducts((config.value?.products??[]).filter(p=>p.choices.some(c=>c.station===r.station&&c.stage===r.stage)),r.query)
const consumable=a=>config.value?.consumables.find(m=>m.code===a.code)
const extraOptions=(r,a)=>rankProducts((config.value?.consumables??[]).filter(m=>!r.materials.some(x=>x.code===m.code)&&(!r.consumables.some(x=>x!==a&&x.code===m.code)||a.code===m.code)),a.query)
const modeLabel=m=>m==='cut'?'برش':m==='pack'?'بسته‌بندی':'دوخت / مرحله‌ای'
function resetProduct(r){r.productCode='';r.query='';r.quantity='';r.formulaKey='';r.materials=[];r.consumables=[];r.net='';r.waste='';r.rollCount='';r.rollLength=''}
function changeStation(r){r.stage='';resetProduct(r)}
function choose(r,p){resetProduct(r);r.productCode=p.code;r.formulaKey=choice(r)?.variants.length===1?choice(r).variants[0].key:'';changeVariant(r)}
function changeVariant(r){r.materials=(variant(r)?.materials??[]).map(m=>({...m,net:'',waste:'',suggested:null}));r.consumables=[]}
function addExtra(r){if(r.consumables.length<12)r.consumables.push({key:++materialID,code:'',query:'',net:'',waste:''})}
function selectExtra(a,m){a.code=m.code;a.query='';a.net='';a.waste=''}
function clearExtra(a){a.code='';a.query='';a.net='';a.waste=''}
const roll=r=>shop.value==='1'&&choice(r)?.mode==='cut'
function validateOutput(){
 const seen=new Set()
 if(provided(power.value)&&(num(power.value,true)===null||num(power.value,true)>1440))return 'قطعی برق را به دقیقه، از ۰ تا ۱۴۴۰ وارد کنید.'
 for(const [i,r] of rows.value.entries()){const c=choice(r),label='ردیف '+fa(i+1)+'؛ ';if(!c||!(num(r.quantity,true)>0))return label+'مرحله، کالا و تعداد واقعی را وارد کنید.';const key=[r.station,r.stage,r.productCode].join('|');if(seen.has(key))return label+'این محصول و مرحله تکراری است.';seen.add(key);if(c.variants.length&&!variant(r))return label+'نوع مواد را انتخاب کنید.'}
 return ''
}
function validateMaterials(){
 for(const [i,r] of rows.value.entries()){
  const label='ردیف '+fa(i+1)+'؛ ',valid=(x,u)=>!provided(x)||num(x,wholeMaterialUnit(u))!==null
  for(const a of r.materials)if(!valid(a.net,a.unit)||!valid(a.waste,a.unit))return label+'مصرف و ضایعات را بررسی کنید.'
  const used=new Set(r.materials.map(a=>a.code))
  for(const a of r.consumables){const m=consumable(a);if(!m||used.has(a.code)||!provided(a.net)||!valid(a.net,m.unit)||!valid(a.waste,m.unit)||!(num(a.net)>0||waste(a.waste)>0))return label+'ماده مصرفی و مقدار را بررسی کنید.';used.add(a.code)}
  if(choice(r)?.mode==='cut'&&!variant(r)&&(!valid(r.net,'متر')||!valid(r.waste,'متر')))return label+'مصرف و ضایعات پارچه را بررسی کنید.'
  if(roll(r)&&(provided(r.rollCount)&&!(num(r.rollCount,true)>0)||provided(r.rollLength)&&!(num(r.rollLength)>0)))return label+'قد و تعداد طاقه را مثبت وارد کنید یا خالی بگذارید.'
 }
 return ''
}
function proposalRows(){return rows.value.map(r=>({station:r.station,stage:r.stage,productCode:r.productCode,quantity:num(r.quantity,true),formulaKey:r.formulaKey}))}
async function loadSuggestions(){
 const epoch=++suggestionEpoch,selected=config.value,requested=proposalRows(),signature=JSON.stringify(requested)
 for(const r of rows.value)for(const a of r.materials)a.suggested=null
 if(!selected||!requested.length||!rows.value.some(r=>r.materials.length))return
 suggestionBusy.value=true
 try{
  const result=await $fetch(endpoint,{method:'POST',body:{token:selected.token,website:website.value,proposal:{shop:shop.value,rows:requested}},retry:0,cache:'no-store'})
  if(epoch!==suggestionEpoch||config.value!==selected||step.value!==2||signature!==JSON.stringify(proposalRows())||!Array.isArray(result?.suggestions))return
  for(const entry of result.suggestions){const r=rows.value[entry.index];if(!r||!Array.isArray(entry.materials))continue;for(const m of entry.materials){const a=r.materials.find(a=>a.code===m.code);if(a&&Number.isFinite(m.quantity)&&m.quantity>=0)a.suggested=m.quantity}}
 }catch{}finally{if(epoch===suggestionEpoch)suggestionBusy.value=false}
}
function moveNext(){const e=validateOutput()||(step.value===2?validateMaterials():'');if(e){error.value=e;return}error.value='';step.value++;if(step.value===2)void loadSuggestions();window.scrollTo({top:0,behavior:'smooth'})}
function back(){if(!busy.value&&!pending.value&&step.value>1){step.value--;error.value=''}}
async function loadCalendar(){loading.value=true;error.value='';try{const d=await $fetch(endpoint,{retry:0,cache:'no-store'});if(!d?.today||!Array.isArray(d.workshops))throw Error();calendar.value=d}catch{error.value='تقویم باز نشد. دوباره تلاش کنید.'}finally{loading.value=false}}
async function chooseDay(w){
 if(busy.value||!w.working)return;loading.value=true;error.value=''
 try{const d=await $fetch(endpoint,{query:{workshop:w.shop},retry:0,cache:'no-store'});if(!d?.working||d.shop!==w.shop||!d.token||!Array.isArray(d.products))throw Error();config.value=d;shop.value=w.shop;step.value=1;rows.value=[blank()];power.value='';receipt.value=null;pending.value=null;website.value='';await nextTick();window.scrollTo({top:0,behavior:'smooth'})}catch{error.value='فرم باز نشد. دوباره تلاش کنید.'}finally{loading.value=false}
}
function returnCalendar(){if(!receipt.value&&rows.value.some(r=>r.productCode||r.quantity)&&!confirm('اطلاعات ارسال‌نشده حذف شود؟'))return;config.value=null;shop.value='';pending.value=null;receipt.value=null;error.value='';void loadCalendar()}
function payload(){return {id:crypto.randomUUID(),date:config.value.today,shop:shop.value,power:provided(power.value)?num(power.value,true):0,rows:rows.value.map(r=>({station:r.station,stage:r.stage,productCode:r.productCode,quantity:num(r.quantity,true),formulaKey:r.formulaKey,materials:r.materials.map(a=>({code:a.code,net:num(a.net),waste:waste(a.waste)})),...(r.consumables.length?{consumables:r.consumables.map(a=>({code:a.code,net:num(a.net),waste:waste(a.waste)}))}:{}),cutLengthMeters:null,cutLengths:null,cutUnknownNetMeters:choice(r)?.mode==='cut'&&!variant(r)?num(r.net):null,cutUnknownWasteMeters:choice(r)?.mode==='cut'&&!variant(r)?waste(r.waste):null,...(roll(r)?{rollCount:num(r.rollCount,true),rollLengthMeters:num(r.rollLength)}:{})}))}}
async function submit(){
 if(busy.value||receipt.value||step.value!==3)return
 if(!pending.value){const e=validateOutput()||validateMaterials();if(e){error.value=e;return}pending.value=payload()}
 busy.value=true;error.value=''
 try{const r=await $fetch(endpoint,{method:'POST',body:{token:config.value.token,website:website.value,report:pending.value},retry:0,cache:'no-store'});if(!r?.ok||r.receipt!==pending.value.id||r.status!=='pending')throw Error();receipt.value=r;pending.value=null}
 catch(e){const status=e.statusCode??e.response?.status
  const guard=e.data?.data??e.data;const cutError=status===409&&['cut-model','cut-quantity','cut-source','cut-stock'].includes(guard?.code);if(cutError){pending.value=null;step.value=2;error.value=guard.code==='cut-model'?'برش مربوط به این مدل هنوز مشخص نیست.':guard.code==='cut-quantity'?'مصرف و ضایعات برش را مشخص کنید.':guard.code==='cut-source'?'موجودی برش قابل بررسی نیست.':'موجودی برش کافی نیست یا قابل تأیید نیست.';if(/^\d{4}\/\d{2}\/\d{2}$/.test(guard.sourceDate??''))error.value+=' مبنا: کاردکس '+guard.sourceDate+'.';}else if(status===400){pending.value=null;step.value=1;error.value='گزارش معتبر نیست. مقادیر را بررسی کنید.'}
  else if(status===403){try{const d=await $fetch(endpoint,{query:{workshop:shop.value},retry:0,cache:'no-store'});if(d?.today===config.value.today&&d.token){config.value.token=d.token;error.value='فرم به‌روز شد. همین گزارش را دوباره ارسال کنید.'}else error.value='مهلت ثبت امروز پایان یافته است.'}catch{error.value='مهلت فرم تمام شد. برای تلاش دوباره همین صفحه را باز نگه دارید.'}}
  else if(status===429)error.value='ارسال زیاد است. کمی بعد همین گزارش را دوباره ارسال کنید.'
  else error.value='ثبت گزارش تأیید نشد. برای جلوگیری از تکرار، همین گزارش را دوباره ارسال کنید.'
 }finally{busy.value=false}
}
onMounted(loadCalendar)
</script>
<template>
 <main dir="rtl" class="public-report">
  <header class="report-header"><img src="/meditoos-icon-192.png" width="48" height="48" alt=""><div><p>تولیدیار</p><h1>ثبت گزارش تولید روزانه</h1></div><a v-if="props.showPanelLink" class="panel-link" href="/panel-login?production_return=%2Fproduction">ورود به پنل</a></header>
  <div v-if="loading" role="status" class="notice">در حال آماده‌سازی…</div>
  <p v-if="error" role="alert" class="error">{{error}}</p>
  <template v-if="!config">
   <h2>روز ثبت گزارش را انتخاب کنید</h2><p class="muted">فقط گزارش روز کاری امروز ثبت می‌شود. پس از تأیید مدیر در آمار می‌آید.</p>
   <div v-if="calendar" class="calendars">
    <article v-for="w in calendar.workshops" :key="w.shop" class="calendar-card"><div class="calendar-heading"><h3>کارگاه {{fa(w.shop)}}</h3><span>{{monthName}}</span></div><div class="calendar-grid"><span v-for="d in weekdays" :key="d" class="weekday">{{d}}</span><template v-for="d in grid" :key="d.key"><span v-if="d.blank" class="blank"></span><button v-else type="button" class="day" :class="{today:d.today,closed:!d.working||d.today&&!w.working}" :disabled="loading||!d.today||!w.working" :aria-label="fa(d.date)+'، کارگاه '+fa(w.shop)" @click="chooseDay(w)">{{fa(d.n)}}<small v-if="d.today">{{w.working?'ثبت':'تعطیل'}}</small></button></template></div><p v-if="!w.working" class="muted">امروز امکان ثبت گزارش وجود ندارد.</p></article>
   </div>
   <button v-else-if="!loading" type="button" @click="loadCalendar">تلاش دوباره</button>
  </template>
  <template v-else>
   <div class="form-bar"><button type="button" class="secondary" :disabled="busy||!!pending" @click="returnCalendar">بازگشت به تقویم</button><strong>کارگاه {{fa(shop)}} · {{fa(config.today)}}</strong></div>
   <section v-if="receipt" class="card success" role="status"><h2>گزارش دریافت شد</h2><p>در انتظار تأیید مدیر؛ هنوز در آمار تولید نیست.</p><button @click="returnCalendar">بازگشت به تقویم</button></section>
   <template v-else>
    <ol class="stepper"><li v-for="(label,i) in steps" :key="label" :class="{active:step===i+1,done:step>i+1}"><b>{{fa(i+1)}}</b>{{label}}</li></ol>
    <div v-if="step===1" class="form-content">
     <article v-for="(r,i) in rows" :key="r.key" class="card"><div class="row-heading"><h3>محصول {{fa(i+1)}}</h3><button v-if="rows.length>1" type="button" class="secondary" @click="rows.splice(i,1)">حذف ردیف</button></div>
      <label>مرحله تولید<select v-model="r.station" @change="changeStation(r)"><option value="">انتخاب مرحله</option><option v-for="s in config.stations" :key="s.code" :value="s.code">{{s.name}}</option></select></label>
      <label v-if="station(r)?.rollOnly">نوع فعالیت<select v-model="r.stage" @change="resetProduct(r)"><option value="">انتخاب</option><option value="cut">برش</option><option value="pack">بسته‌بندی</option></select></label>
      <SabaSearchCombobox v-if="r.station&&(!station(r)?.rollOnly||r.stage)" :id="'public-product-'+r.key" :query="r.query" :selected-name="product(r)?.name||''" :selected-code="r.productCode" :options="matching(r)" label="محصول" required @query="v=>r.query=v" @select="p=>choose(r,p)" @clear="resetProduct(r)"/>
      <template v-if="choice(r)"><label>تعداد واقعی ({{choice(r).unit}})<input v-model="r.quantity" inputmode="numeric" maxlength="7" placeholder="۰"></label><label v-if="choice(r).variants.length>1">نوع مواد<select v-model="r.formulaKey" @change="changeVariant(r)"><option value="">انتخاب نوع مواد</option><option v-for="v in choice(r).variants" :key="v.key" :value="v.key">{{v.label}} · {{v.materials.map(m=>m.name).join('، ')}}</option></select></label></template>
     </article>
     <button v-if="rows.length<12" type="button" class="secondary add" @click="rows.push(blank())">+ افزودن محصول</button>
     <div class="card"><label>قطعی برق (دقیقه، اختیاری)<input v-model="power" inputmode="numeric" maxlength="4" placeholder="۰"></label></div>
    </div>
    <div v-else-if="step===2" class="form-content">
     <article v-for="r in rows" :key="r.key" class="card"><h3>{{product(r)?.name}} · {{modeLabel(choice(r)?.mode)}}</h3>
      <p class="muted">مصرف واقعی و ضایعات را وارد کنید. پیشنهادها قابل اصلاح‌اند؛ مقدار نامعلوم را خالی بگذارید. ضایعات خالی صفر است.</p><p v-if="suggestionBusy" class="muted" role="status">در حال محاسبه پیشنهاد مصرف…</p>
      <div v-for="a in r.materials" :key="a.code" class="material"><strong>{{a.name}} · {{a.unit}}</strong><div v-if="a.suggested!==null&&a.suggested!==undefined" class="material-suggestion"><span>پیشنهاد مصرف: <b>{{fa(a.suggested)}} {{a.unit}}</b></span><button v-if="!provided(a.net)" type="button" class="secondary" @click="a.net=String(a.suggested)">استفاده از پیشنهاد</button></div><div class="pairs"><label>مصرف خالص<input v-model="a.net" inputmode="decimal" maxlength="18" :placeholder="a.suggested!==null&&a.suggested!==undefined?fa(a.suggested):''"></label><label>ضایعات<input v-model="a.waste" inputmode="decimal" placeholder="۰" maxlength="18"></label></div></div>
      <div v-if="choice(r)?.mode==='cut'&&!variant(r)" class="pairs"><label>مصرف خالص پارچه (متر)<input v-model="r.net" inputmode="decimal"></label><label>ضایعات (متر)<input v-model="r.waste" inputmode="decimal" placeholder="۰"></label></div>
      <div v-if="roll(r)" class="pairs"><label>قد طاقه (متر، اختیاری)<input v-model="r.rollLength" inputmode="decimal"></label><label>تعداد طاقه (اختیاری)<input v-model="r.rollCount" inputmode="numeric"></label></div>
      <div v-for="a in r.consumables" :key="a.key" class="material"><SabaSearchCombobox :id="'public-material-'+a.key" :query="a.query" :selected-name="consumable(a)?.name||''" :selected-code="a.code" :options="extraOptions(r,a)" label="ماده مصرفی" @query="v=>a.query=v" @select="m=>selectExtra(a,m)" @clear="clearExtra(a)"/><div class="pairs"><label>مصرف ({{consumable(a)?.unit||'واحد'}})<input v-model="a.net" inputmode="decimal"></label><label>ضایعات<input v-model="a.waste" inputmode="decimal" placeholder="۰"></label></div><button type="button" class="secondary" @click="r.consumables=r.consumables.filter(x=>x.key!==a.key)">حذف قلم</button></div>
      <button v-if="r.consumables.length<12" type="button" class="secondary" @click="addExtra(r)">+ افزودن قلم مصرفی</button>
     </article>
    </div>
    <div v-else class="card review"><h2>مرور گزارش</h2><p>قطعی برق: {{fa(power||0)}} دقیقه</p><article v-for="r in rows" :key="r.key"><h3>{{product(r)?.name}}</h3><p>{{station(r)?.name}} · {{modeLabel(choice(r)?.mode)}} · <strong>{{fa(r.quantity)}} {{choice(r)?.unit}}</strong></p><p v-for="a in [...r.materials,...r.consumables]" :key="a.code">{{a.name||consumable(a)?.name}}: {{provided(a.net)?fa(a.net):'ثبت نشده'}} · ضایعات {{fa(waste(a.waste))}}</p><p v-if="choice(r)?.mode==='cut'&&!variant(r)">مصرف پارچه: {{provided(r.net)?fa(r.net):'ثبت نشده'}} متر · ضایعات {{fa(waste(r.waste))}} متر</p><p v-if="roll(r)">قد طاقه: {{r.rollLength?fa(r.rollLength):'ثبت نشده'}} · تعداد: {{r.rollCount?fa(r.rollCount):'ثبت نشده'}}</p></article><p class="muted">مدیر گزارش را پس از ارسال بررسی می‌کند.</p></div>
    <input v-model="website" class="trap" tabindex="-1" aria-hidden="true" autocomplete="off">
    <div class="actions"><button v-if="step>1&&!pending" type="button" class="secondary" :disabled="busy" @click="back">قبلی</button><button v-if="step<3" @click="moveNext">ادامه</button><button v-else :disabled="busy" @click="submit">{{busy?'در حال ارسال…':pending?'تلاش دوباره برای همین گزارش':'ارسال گزارش'}}</button></div>
   </template>
  </template>
 </main>
</template>
<style scoped>
.public-report{max-width:1120px;margin:auto;padding:22px 18px 48px;box-sizing:border-box;color:#233f39}.report-header{display:flex;align-items:center;gap:14px;padding:12px 0 18px;border-bottom:1px solid #dce8e7;margin-bottom:24px}.panel-link{margin-inline-start:auto;display:inline-flex;align-items:center;min-height:44px;background:#e6eeeb;color:#215d50;text-decoration:none;padding:8px 12px;border-radius:10px;font-weight:700;white-space:nowrap}.report-header{flex-wrap:wrap}.report-header img{border-radius:11px}.report-header h1{font-size:clamp(1.35rem,4vw,2rem);margin:2px 0}.report-header p,.muted{color:#60756e;line-height:1.75}.report-header p{margin:0;font-size:.8rem}.calendars{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.calendar-card,.card{border:1px solid #dbe8e4;border-radius:20px;padding:18px;background:white;min-width:0;box-shadow:0 6px 20px #173a3510}.calendar-heading,.row-heading,.form-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.calendar-heading{margin-bottom:12px}.calendar-heading h3{margin:0;color:#176859}.calendar-heading span{background:#e8f5f0;padding:7px 12px;border-radius:20px}.calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.weekday{text-align:center;color:#71847e;font-size:.85rem;padding:4px}.day{border:1px solid #e3ebe8;background:#f6faf8;color:#51655c;border-radius:10px;display:grid;place-items:center;min-height:51px;gap:1px;padding:4px;font:inherit}.day:disabled{opacity:.68;cursor:default}.day.closed{background:#f2f0f0;color:#9b8e8e}.day.today{border:2px solid #127f69;background:#e2f6ec;color:#09644e;font-weight:800}.day.today:not(:disabled){background:#127f69;color:#fff}.day small{font-size:.7rem}.card{margin-bottom:13px}.form-bar{margin-bottom:14px}.stepper{display:flex;list-style:none;padding:0;gap:7px;margin:0 0 18px}.stepper li{flex:1;background:#eef3f1;border-radius:12px;padding:8px;display:flex;align-items:center;gap:6px;min-width:0;font-size:.9rem}.stepper li b{background:#d7e9e2;border-radius:50%;width:26px;height:26px;display:grid;place-items:center;flex:none}.stepper li.active{background:#dcf4ea;color:#075e48;font-weight:800;border:1px solid #a7e1cd}.stepper li.done{background:#e4f2ee;color:#176859}.form-content,.review{max-width:850px;margin:auto}.card h3{margin:0 0 12px}.card label{display:grid;gap:5px;margin:8px 0;font-weight:600}.card input,.card select{min-height:46px;width:100%;box-sizing:border-box;border:1px solid #b8d2c8;border-radius:9px;padding:10px;font:inherit;background:white}.pairs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.material{padding:10px 0;border-top:1px solid #dbe8e4}.actions{display:flex;gap:10px;max-width:850px;margin:16px auto}.public-report button:not(.day){font:inherit;min-height:44px;padding:10px 18px;border-radius:10px;border:0;background:#087d68;color:#fff;cursor:pointer}.public-report button:not(.day):disabled{opacity:.6;cursor:default}.public-report button.secondary{background:#e6eeeb;color:#215d50}.actions button{flex:1}.add{margin:0 0 12px;width:100%}.error{background:#fff0ee;border:1px solid #e4b7b0;border-radius:12px;padding:12px;color:#8f2f26}.notice,.success{background:#e8f7ef;padding:14px;border-radius:12px}.review article{border-top:1px solid #dbe8e4;padding:12px 0}.review article p{margin:6px 0}.trap{position:absolute;left:-10000px;top:-10000px;width:1px;height:1px;opacity:0}@media(max-width:720px){.public-report{padding:14px 10px 30px}.calendars{grid-template-columns:1fr;gap:12px}.calendar-card,.card{padding:13px}.stepper li{font-size:.75rem;flex-direction:column;text-align:center;gap:4px}.day{min-height:45px;padding:3px}.calendar-grid{gap:4px}}
.material-suggestion{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:7px 0;color:#176859;font-size:.88rem}
</style>
