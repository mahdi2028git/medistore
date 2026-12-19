<script setup>
const props=defineProps({company:{type:String,required:true}})
const saba=props.company==='saba'
const title=saba?'موجودی گزارش‌شدهٔ صبا در لیوو':'ماندهٔ مجازی آیمد میهن'
useHead({title,meta:[{name:'robots',content:'noindex, nofollow'}]})
const report=ref(null),busy=ref(false),error=ref(''),search=ref(''),filter=ref('all')
const missing='نیازمند داده'
const normalize=s=>String(s??'').normalize('NFKC').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)&15).replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase().trim()
const rows=computed(()=>{
 const q=normalize(search.value)
 return (report.value?.rows??[]).filter(r=>{
  if(filter.value==='missing'&&r.quantity!==null)return false
  if(filter.value==='zero'&&r.quantity!==0)return false
  if(filter.value==='positive'&&!(r.quantity>0))return false
  return !q||[r.name,r.code,r.id,r.warehouse].some(x=>normalize(x).includes(q))
 })
})
async function refresh(){
 if(busy.value)return
 busy.value=true
 error.value=''
 report.value=null
 try{
  const result=await $fetch(saba?'/api/admin/saba-inventory':'/api/admin/mihan-inventory',{cache:'no-store',retry:0})
  if(result?.source!==(saba?'saba-livo':'mihan-imed-virtual')||!Array.isArray(result.rows))throw Error()
  report.value=result
 }catch(e){
  error.value=[401,403].includes(e.statusCode??e.status)?'ورود با حساب مدیر مجاز لازم است.':'گزارش در دسترس نیست. موجودی نامشخص است.'
 }finally{busy.value=false}
}
onMounted(refresh)
</script>
<template>
 <main class="inventory" dir="rtl">
  <a href="/dashboard">بازگشت به مدیریت</a>
  <h1>{{title}}</h1>
  <p>{{saba?'آخرین تعداد ارسالی لیوو برای شناسهٔ فروشگاه است. موجودی فیزیکی یا لحظه‌ای صبا تأیید نشده است. زمان‌ها به وقت UTC هستند.':'گزارش فعال انبار مجازی آیمد است. موجودی فیزیکی یا لحظه‌ای نیست. منبع ممکن است فقط مانده‌های مثبت را بدهد. نبودن ردیف به معنی صفر نیست.'}}</p>
  <button :disabled="busy" @click="refresh">بازخوانی گزارش</button>
  <p role="status" v-if="busy||error">{{busy?'در حال دریافت…':error}}</p>
  <template v-if="report">
   <p>{{saba?'آخرین دریافت لیوو':'تاریخ گزارش فعال'}} · <bdi>{{report.snapshot??missing}}</bdi></p>
   <div class="filters">
    <label>جستجوی کد، شناسه، نام یا انبار<input type="search" v-model="search"></label>
    <label>وضعیت تعداد<select v-model="filter">
     <option value="all">همه</option><option value="positive">مثبت</option>
     <option value="zero">صفر ثبت‌شده</option><option value="missing">{{missing}}</option>
    </select></label>
   </div>
   <p role="status">{{report.rows.length?rows.length+' ردیف از '+report.rows.length:'گزارش فاقد ردیف است · نیازمند داده'}}</p>
   <div class="cards">
    <article v-for="(r,i) in rows" :key="i">
     <h2>{{r.name??missing}}</h2>
     <strong>تعداد {{r.quantity==null?missing:r.quantity.toLocaleString('fa-IR')}}</strong>
     <dl>
      <dt>واحد</dt><dd>{{r.unit??missing}}</dd>
      <dt>{{saba?'کد کالا / GTIN':'IRC'}}</dt><dd><bdi>{{r.code??missing}}</bdi></dd>
      <dt>{{saba?'شناسهٔ فروشگاه':'کد انبار مجازی'}}</dt><dd><bdi>{{r.id??missing}}</bdi></dd>
      <dt>انبار</dt><dd>{{r.warehouse??missing}}</dd>
      <dt>{{saba?'آخرین دریافت':'به‌روزرسانی یا تاریخ گزارش'}}</dt><dd><bdi>{{r.updated??missing}}</bdi></dd>
     </dl>
    </article>
   </div>
  </template>
 </main>
</template>
<style scoped>
.inventory{max-width:1120px;overflow-wrap:anywhere}
h1{font-size:clamp(20px,4vw,30px)}
.filters,.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px}
label{display:grid;gap:6px;min-width:0}
select,input{font:inherit;width:100%;padding:10px;border:1px solid #9ab9bb;border-radius:10px;background:white}
article{background:white;border:1px solid #dce7e9;padding:16px;border-radius:16px}
h2{font-size:17px;margin:0 0 8px}
strong{color:#08665f}
dl{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-bottom:0;font-size:14px}
dt{color:#526a76}
dd{margin:0;text-align:end}
</style>
