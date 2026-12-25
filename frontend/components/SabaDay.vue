<script setup>
import SabaSearchCombobox from './SabaSearchCombobox.vue'
import {rankProducts} from '../shared/product-name-search.mjs'
import {production,lost,patientWear} from '../shared/saba-pack.mjs'
import {computed,ref,onMounted,useId} from 'vue'
import {solar,tehranToday} from '../shared/saba-survey.mjs'
import {shops,dayState,openDay,addProduct,finalizeDay,sku} from '../shared/saba-day.mjs'
import SabaFields from './SabaFields.vue'
const productPickerId='daily-planner-product-'+useId()
const props=defineProps(['form','logFields','actualFields','locked','initial','catalog'])
const emit=defineEmits(['store','setup','select','capacity'])
const part=ref(1),productQuery=ref('')
const productOptions=computed(()=>rankProducts(props.catalog.filter(g=>String(g.shop)===shop.value),productQuery.value))
const eligible=r=>r&&patientWear({...r,shop:shop.value})&&props.catalog.some(g=>patientWear(g)&&String(g.code)===r.code)
const shiftFields=l=>props.logFields.slice(1).map(([key,name,type])=>[
 key,name,key==='stage'&&!eligible(current.value.rows.find(r=>r.key===l.key))?type.filter(t=>t!=='دوخت و دکمه‌زنی'):type
])
const day=ref(props.initial?.date||tehranToday()),shop=ref(props.initial?.shop||''),message=ref('')
const date=computed(()=>solar(day.value))
const current=computed(()=>dayState(props.form,shop.value,day.value))
const products=computed(()=>props.form.jobs.filter(j=>j.shop===shop.value&&j.code?.trim()&&j.name?.trim()&&j.unit))
const history=computed(()=>Object.values(props.form.daily??{}).filter(r=>r.shop===shop.value).sort((a,b)=>b.date.localeCompare(a.date)))
const fa=x=>String(x??'نیازمند داده').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const totals=computed(()=>products.value.map(j=>{
 const rows=history.value.filter(d=>d.final&&!d.holiday).flatMap(d=>d.rows.filter(r=>r.key===sku(j)&&r.unit===j.unit))
 return {name:j.name,variant:j.variant,unit:j.unit,count:rows.length,total:rows.length?rows.reduce((sum,r)=>sum+r.good,0):null}
}))
function choose(s){
 emit('select',s);part.value=1;shop.value=s;message.value=''
 if(date.value&&!props.locked)openDay(props.form,s,date.value)
}
function finish(){
 message.value=finalizeDay(current.value)
 if(!message.value)emit('store')
}
function remove(i){
 const d=current.value
 if(d.logs.some(l=>l.key===d.rows[i].key)){message.value='ابتدا ردیف‌های شیفت این کالا را حذف کنید.';return}
 if(confirm('ردیف این روز حذف شود؟'))d.rows.splice(i,1)
}
function pick(code){
 const g=props.catalog.find(g=>String(g.shop)===shop.value&&String(g.code)===code)
 if(!g)return
 let j=products.value.find(j=>sku(j)===sku({code}))
 if(!j){
  j={shop:shop.value,code,name:g.name,unit:g.basis,variant:'',parts:[],days:[],steps:[],actual:[],logs:[]}
  const i=props.form.jobs.findIndex(x=>!x.shop&&!x.code&&!x.name&&!x.steps.length&&!x.days.length&&!x.parts.length&&!x.unit&&x.estimate==null)
  if(i>=0)props.form.jobs.splice(i,1,j)
  else props.form.jobs.push(j)
 }
 addProduct(current.value,j)
}
onMounted(()=>{
 const s=new URLSearchParams(location.search).get('workshop')
 if(!props.initial&&shops.includes(s))choose(s)
})
</script>
<template>
 <div class="daily">
  <h3>ثبت روزانهٔ کارگاه</h3>
  <p><b>خیاط</b> · پایان شیفت به سرپرست بگویید چه کاری انجام دادید، چند تکه سالم بود، چند تکه دوباره‌کاری یا ضایعات شد و چند دقیقه کار متوقف بود.</p>
  <p><b>سرپرست</b> · در پایان روز فقط محصول سالمِ کامل و بسته‌هایی را که واقعاً آماده شده‌اند بشمارید. تعداد مرحله‌ها را به جمع روز اضافه نکنید. برای ادامهٔ دفتر، فایل رمزدار قبلی را باز کنید.</p>
  <div class="switch">
   <button v-for="s in shops" :key="s"  :aria-pressed="shop===s" @click="choose(s)">
    کارگاه {{fa(s)}} · {{dayState(form,s,day)?.final?'نهایی':dayState(form,s,day)?'پیش‌نویس':'باز کردن'}}
   </button>
  </div>
  <label v-if="shop">تاریخ شمسی روز کاری<input v-model="day" placeholder="۱۴۰۵/۰۱/۰۱" @input="message='';part=1" @change="choose(shop)"></label>
  <p v-if="!date">تاریخ معتبر شمسی لازم است.</p>
  <label v-if="history.length">روزهای این کارگاه
   <select :value="date" @change="day=$event.target.value;message='';part=1">
    <option disabled value="">انتخاب روز</option>
    <option v-for="r in history" :value="r.date">{{fa(r.date)}} · {{r.final?'نهایی':'پیش‌نویس'}}</option>
   </select>
  </label>
  <article v-if="current">
   <h3>کارگاه {{fa(shop)}} · {{fa(date)}} · {{current.final?'نهایی':'پیش‌نویس'}}</h3>
   <div class="steps" v-if="!current.holiday">
    <button v-for="(title,i) in ['۱. کالاها','۲. شیفت و توقف','۳. مرور']" :aria-pressed="part===i+1" @click="part=i+1">{{title}}</button>
   </div>
   <fieldset :disabled="current.final||locked">
    <label><input type="checkbox" v-model="current.holiday"> تعطیل / بدون تولید برنامه‌ریزی‌شده</label>
    <template v-if="!current.holiday">
     <div v-show="part===1">
     <p>برای هر کالا یک ردیف خروجی سالم بزنید. محصول اصلاح‌شده فقط یک بار شمرده شود. ردیف‌های شیفت برای تحلیل‌اند و به خروجی روز جمع نمی‌شوند.</p>
     <SabaSearchCombobox :id="productPickerId" :query="productQuery" :options="productOptions.map(g=>({code:String(g.code),name:g.name,unit:g.basis}))" label="انتخاب محصول تولیدی" placeholder="نام، کد یا مدل کالا" @query="productQuery=$event" @select="g=>{pick(g.code);productQuery=''}" @clear="productQuery=''"/>
     <button @click="emit('setup',shop)">اطلاعات پایهٔ کارگاه {{fa(shop)}}</button>
     <p v-if="!products.length">ابتدا کد، نام و واحد مدل را در اطلاعات پایه وارد کنید.</p>
     <button v-for="j in products" :disabled="current.rows.some(r=>r.key===sku(j))" @click="addProduct(current,j)">افزودن {{j.name}} {{j.variant}} · {{j.code}} · {{j.unit}}</button>
     <section v-for="(r,i) in current.rows" :key="r.key">
      <b>{{fa(date)}} · {{r.name}} {{r.variant}} · {{r.unit}}</b>
      <SabaFields :row="r" :fields="r.unit==='ست'?[['good','ست سالم واقعاً تکمیل‌شده','n'],...actualFields.slice(2)]:actualFields.slice(1)"/>
      <template v-if="r.unit==='ست'">
       <p>شمارش اجزا اختیاری است. همهٔ اجزای لازم را بنویسید و برای جزء موجودنبوده صفر بزنید. اجزای آماده از قبل را فقط در شمارش اجزای در دسترس بیاورید. به تولید امروز اضافه نکنید. بستهٔ امروز را جدا بشمارید.</p>
       <div v-for="(c,k) in r.components">
        <SabaFields :row="c" :fields="[['name','جزء'],['perSet','نیاز هر ست','n'],['good','تعداد سالم جزء','n']]"/>
        <button @click="r.components.splice(k,1)">حذف جزء</button>
       </div>
       <button @click="(r.components??=[]).push({})">افزودن جزء روز</button>
       <SabaFields :row="r" :fields="[['packSize','اندازهٔ تأییدشدهٔ بسته این مدل (ست)','n'],['packed','بستهٔ کامل واقعی','n']]"/>
       <p v-if="production(r).issue" role="alert">{{production(r).issue}}</p>
       <p v-else>سقف اجزا {{fa(production(r).ceiling)}} ست · سقف بسته {{fa(production(r).limit)}} · ست قابل عرضه {{fa(production(r).available)}}</p>
      </template>
      <button @click="remove(i)">حذف کالا</button>
     </section>
     </div>
     <div v-show="part===2">
     <h4>شیفت‌ها و توقف‌های همین روز</h4>
     <p>تعداد نفر و چرخ برای توضیح شیفت است. مجموع مدل‌ها را به‌عنوان تعداد افراد کارگاه نشمارید. برای نگهداری این جزئیات دفتر رمزدار بگیرید.</p>
     <p v-if="current.rows.some(eligible)">فقط برای لباس راحتی بیمار «دوخت و دکمه‌زنی» را انتخاب کنید. زمان کل و تعداد سالم را یک بار بنویسید. برای بقیه «دوخت» کافی است.</p>
     <p>اگر چند نفر یا چند مدل هم‌زمان منتظر بودند، دقیقه‌های مشترک را یک بار ثبت کنید. برای توقف هم‌زمان چند علت، علت اصلی را انتخاب کنید. چرخ معیوب را از کار خارج کنید و به مسئول تعمیر اطلاع دهید.</p>
     <p>برای ثبت اختیاری زمان آماده‌سازی، علت تعویض مدل، نخ، ماسوره یا تنظیم چرخ را بزنید و دقیقه را در توقف غیربرقی بنویسید. این زمان از سالم واقعی دوباره کم نمی‌شود.</p>
     <p>زمان اثر برق را فقط یک بار در ستون برق وارد کنید. اگر فقط برق بوده، برای توقف غیربرقی «بدون توقف» و صفر بزنید. در گزارش همین روز، اگر برق قطع نشده صفر بزنید؛ خالی هم صفر ذخیره می‌شود.</p>
     <section v-for="(l,i) in current.logs" :key="i">
      <b>تاریخ شیفت {{fa(date)}}</b>
      <label>کالای شیفت<select v-model="l.key" @change="l.stage=undefined"><option v-for="r in current.rows" :value="r.key">{{r.name}} {{r.variant}} · {{r.code}}</option></select></label>
      <SabaFields v-if="l.cause!=='برق'" :row="l" :fields="shiftFields(l)"/>
      <SabaFields v-else :row="l" :fields="[...logFields.slice(1,8),['stop','دقایق واقعی کار ازدست‌رفته بر اثر برق','n']]"/>
      <SabaFields :row="l" :fields="[['peopleCount','نفر حاضر در این شیفت','n'],['machineCount','چرخ فعال در این شیفت','n'],['handoff','سالم تحویل‌شده به ایستگاه بعد، جدا از محصول نهایی','n'],['handoffUnit','واحد تحویل',['قطعه','عدد','ست']],['handoffTo','ایستگاه مقصد (اختیاری)']]"/>
      <button @click="current.logs.splice(i,1)">حذف توقف</button>
     </section>
     <button :disabled="!current.rows.length" @click="current.logs.push({key:current.rows[0].key,powerLost:0})">افزودن شیفت یا توقف</button>
     </div>
     <div v-if="part===3">
      <p v-for="r in current.rows">{{r.name}} {{r.variant}} · {{fa(r.good)}} {{r.unit}} سالم · ضایعات {{fa(r.waste)}} · دوباره‌کاری {{fa(r.rework)}}</p>
      <p v-for="l in current.logs">{{l.shift}} · {{l.stage}} · تحویل {{fa(l.handoff)}} {{l.handoffUnit}} · نفر حاضر {{fa(l.peopleCount)}} · چرخ فعال {{fa(l.machineCount)}} · {{l.cause==='برق'?'':l.cause+' · '+fa(l.stop)+' دقیقه غیربرقی'}} · اتلاف برق {{fa(lost(l))}} دقیقه</p>
      <p v-if="!current.logs.length">جزئیات شیفت ثبت نشده است.</p>
     </div>
    </template>
   </fieldset>
   <button v-if="!current.holiday&&part<3" @click="part++">مرحله بعد</button>
   <p v-if="!current.final">پیش‌نویس این کارگاه در حافظه است. فقط روزهای نهایی علامت‌خورده به‌عنوان نمونه در برآورد وارد می‌شوند.</p>
   <button v-if="!current.final" @click="emit('store')">ذخیرهٔ پیش‌نویس روز</button>
   <button v-if="!current.final&&(part===3||current.holiday)" @click="finish">ثبت نهایی همین کارگاه و روز</button>
   <button v-if="current.final" @click="current.final=false;message=''">بازگشایی برای اصلاح همین روز</button>
   <p role="status">{{message}}</p>
  </article>
  <button v-if="shop" @click="emit('capacity')">ظرفیت و امکان تحویل</button>
  <h4 v-if="shop">عملکرد نهایی کارگاه {{fa(shop)}} در کل دفتر</h4>
  <p v-for="t in totals">{{t.name}} {{t.variant}} · {{fa(t.count)}} روز ثبت‌شده · {{fa(t.total)}} {{t.unit}}</p>
 </div>
</template>
<style scoped>
.switch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.daily button{white-space:normal;margin:5px 3px;max-width:100%}
.daily button[aria-pressed=false]{background:#e3f2ee;color:#144e48}
.daily input,.daily select{box-sizing:border-box;max-width:100%;min-width:0;font-size:16px}
.daily fieldset{min-width:0;padding:0;border:0;margin:0}
.daily section{padding:10px;border:1px solid #c9dcdb;border-radius:10px;margin-block:10px}
.daily label{display:flex;gap:5px;flex-wrap:wrap}
.daily article{overflow-wrap:anywhere}
</style>

