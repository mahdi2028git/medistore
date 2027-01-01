<script setup>
import SabaSearchCombobox from '../components/SabaSearchCombobox.vue'
import {computed,ref,onMounted} from 'vue'
import {customerOrderUnit} from '../shared/saba-customer-production-order.mjs'
import {wholesalePrefill} from '../shared/storefront-wholesale.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import {digits,solar,tehranToday} from '../shared/saba-survey.mjs'
useHead({title:'ثبت سفارش تولید مدیتوس',meta:[{name:'robots',content:'noindex,follow'},{name:'referrer',content:'no-referrer'}]})
const route=useRoute();let wholesaleApplied=false
const today=tehranToday(),customer=ref(''),phone=ref(''),delivery=ref(''),note=ref(''),website=ref('')
const products=ref([]),loading=ref(true),catalogError=ref(''),query=ref(''),selected=ref(null),quantity=ref(''),color=ref(''),size=ref(''),print=ref(''),lines=ref([])
const busy=ref(false),message=ref(''),receipt=ref(''),pending=ref(null)
const fa=v=>String(v??'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const qty=v=>{const n=Number(digits(String(v)).trim());return Number.isSafeInteger(n)&&n>=1&&n<=1000000?n:null}
const wholesaleMode=computed(()=>route.query.wholesale==='1')
const semantic=ref(null),semanticBusy=ref(false);let semanticEpoch=0
function clearSemantic(){semanticEpoch++;semantic.value=null;semanticBusy.value=false}
const localChoices=computed(()=>rankProducts(products.value.map(p=>({...p,code:p.code??String(p.id)})),query.value))
const choices=computed(()=>{const list=localChoices.value,ids=semantic.value?.mode==='rerank'?semantic.value.ids:[];return [...ids.map(id=>list.find(p=>p.id===id)).filter(Boolean),...list.filter(p=>!ids.includes(p.id))]})
const similarChoices=computed(()=>semantic.value?.mode==='similar'&&!localChoices.value.length?semantic.value.ids.map(id=>products.value.find(p=>p.id===id)).filter(Boolean):[])
async function checkSimilar(){if(semanticBusy.value)return;const q=query.value.trim(),epoch=++semanticEpoch;if(!q)return;semanticBusy.value=true;semantic.value=null;try{const data=await $fetch('/api/product-semantic-search',{method:'POST',body:{query:q},retry:0});if(epoch===semanticEpoch&&q===query.value.trim()&&Array.isArray(data?.ids))semantic.value=data}catch{}finally{if(epoch===semanticEpoch)semanticBusy.value=false}}
function chooseSimilar(p){clearSemantic();query.value=p.name;selected.value=p.id}

const picked=computed(()=>choices.value.find(p=>p.id===Number(selected.value)))
const due=computed(()=>solar(delivery.value))
const locked=computed(()=>busy.value||!!pending.value||!!receipt.value)
const valid=computed(()=>!!customer.value.trim()&&!!phone.value.trim()&&due.value&&due.value>=today&&lines.value.length>0&&lines.value.every(l=>qty(l.quantity)!==null))
async function load(){loading.value=true;catalogError.value='';try{const data=await $fetch('/api/products',{retry:0});if(!Array.isArray(data))throw Error();products.value=data.map(p=>({...p,unit:customerOrderUnit(p)})).filter(p=>p.unit);if(!products.value.length)catalogError.value='محصول قابل سفارش در حال حاضر دریافت نشد.';else if(!wholesaleApplied){const prefill=wholesalePrefill(route.query,products.value);if(prefill){wholesaleApplied=true;if(!note.value)note.value=prefill.note;if(prefill.line&&!lines.value.length)lines.value.push(prefill.line)}}}catch{catalogError.value='فهرست محصولات موقتاً در دسترس نیست.'}finally{loading.value=false}}
onMounted(load)
function add(){
 if(locked.value||!picked.value||qty(quantity.value)===null||lines.value.length>=50)return
 const p=picked.value,c=color.value.trim(),s=size.value.trim(),pr=print.value.trim()
 if(lines.value.some(l=>l.productId===p.id&&l.color===c&&l.size===s&&l.print===pr)){message.value='این مشخصات قبلاً اضافه شده؛ تعداد همان ردیف را اصلاح کنید.';return}
 lines.value.push({productId:p.id,name:p.name,unit:p.unit,quantity:String(qty(quantity.value)),color:c,size:s,print:pr})
 clearSemantic();selected.value=null;query.value='';quantity.value='';color.value='';size.value='';print.value='';message.value=''
}
async function submit(){
 if(busy.value||receipt.value||!pending.value&&!valid.value)return
 if(!pending.value)pending.value={version:1,id:crypto.randomUUID(),customer:customer.value.trim(),phone:phone.value.trim(),deliveryDate:due.value,note:note.value.trim(),website:website.value,lines:lines.value.map(l=>({productId:l.productId,quantity:qty(l.quantity),color:l.color,size:l.size,print:l.print}))}
 busy.value=true;message.value=''
 try{const r=await $fetch('/api/saba-customer-production-order',{method:'POST',body:pending.value,retry:0});if(!r?.ok||r.receipt!==pending.value.id)throw Error();receipt.value=r.receipt;pending.value=null;message.value='درخواست ثبت شد. واحد بازرگانی آن را بررسی می‌کند. قیمت و تحویل هنوز تأیید نشده است.'}
 catch(e){const status=e?.statusCode||e?.response?.status;if([400,409,413,415,429].includes(status))pending.value=null;message.value=e?.data?.statusMessage||'نتیجه ثبت تأیید نشد؛ همین درخواست را دوباره ارسال کنید.'}
 finally{busy.value=false}
}
</script>
<template>
 <main dir="rtl" class="order-page">
  <NuxtLink to="/" class="back">بازگشت به مدیتوس</NuxtLink>
  <header class="card title"><h1>ثبت سفارش تولید</h1><p>درخواست خرید سازمانی برای محصولات مدیتوس؛ پس از بررسی بازرگانی، امکان تولید، قیمت و تحویل مشخص می‌شود.</p><small>تاریخ درخواست: {{fa(today)}}</small><p v-if="wholesaleMode">استعلام خرید عمده است؛ تعداد پیشنهادی را می‌توانید قبل از ثبت تغییر دهید.</p><NuxtLink v-else to="/wholesale" class="back">استعلام قیمت عمده</NuxtLink></header>
  <template v-if="!receipt">
   <section class="card"><h2>اطلاعات درخواست‌کننده</h2><label>نام مشتری / بیمارستان<input v-model="customer" maxlength="120" autocomplete="organization" :disabled="locked" required></label><label>شماره تماس<input v-model="phone" type="tel" inputmode="tel" maxlength="32" autocomplete="tel" :disabled="locked" required></label><label>تاریخ موردنیاز تحویل (شمسی)<input v-model="delivery" placeholder="۱۴۰۵/۱۰/۲۰" inputmode="numeric" maxlength="10" :disabled="locked" required></label><small>تاریخ موردنیاز شماست، نه تعهد تحویل.</small><label class="trap" aria-hidden="true">وب‌سایت<input v-model="website" tabindex="-1" autocomplete="off"></label></section>
   <section class="card"><h2>افزودن محصول</h2><p v-if="loading">در حال دریافت محصولات…</p><p v-else-if="catalogError" role="alert">{{catalogError}} <button :disabled="locked" @click="load">تلاش مجدد</button></p><template v-else>
    <SabaSearchCombobox id="customer-production-product" :query="query" :selected-code="selected==null?'':String(selected)" :selected-name="picked?.name||''" :options="choices.map(p=>({code:String(p.id),name:p.name,unit:p.unit}))" label="محصول" placeholder="نام، کد یا مدل کالا" :disabled="locked" @query="v=>{query=v;selected=null;clearSemantic()}" @select="g=>{selected=Number(g.code);query='';clearSemantic()}" @clear="selected=null"/><button v-if="query.trim().includes(' ')" type="button" class="secondary" :disabled="locked||semanticBusy" @click="checkSimilar">{{semanticBusy?'در حال بررسی…':'بررسی نتایج مشابه'}}</button><p v-if="semantic?.mode==='lexical'">نتیجه بر اساس جستجوی معمول نمایش داده می‌شود.</p><div v-if="similarChoices.length"><p>کالاهای مشابه (انتخاب باید با بررسی شما باشد):</p><button v-for="p in similarChoices" :key="p.id" type="button" @click="chooseSimilar(p)" :disabled="locked">{{p.name}}</button></div>
    
    <label>تعداد {{picked?.unit||''}}<input v-model="quantity" inputmode="numeric" :disabled="locked"></label>
    <details><summary>مشخصات سفارشی (اختیاری)</summary><label>رنگ<input v-model="color" maxlength="100" :disabled="locked"></label><label>اندازه<input v-model="size" maxlength="100" :disabled="locked"></label><label>چاپ / نوشته موردنیاز<input v-model="print" maxlength="180" :disabled="locked"></label></details>
    <button :disabled="locked||!picked||qty(quantity)===null" @click="add">افزودن محصول</button>
   </template></section>
   <section class="card"><h2>محصولات سفارش</h2><p v-if="!lines.length">محصولی اضافه نشده است.</p><div v-for="(l,i) in lines" :key="i" class="line"><div><strong>{{l.name}}</strong><small>{{[l.color,l.size,l.print].filter(Boolean).join(' · ')}}</small></div><label>تعداد {{l.unit}}<input v-model="l.quantity" inputmode="numeric" :disabled="locked"></label><button class="remove" :disabled="locked" @click="lines.splice(i,1)">حذف</button></div><label>توضیحات تکمیلی (اختیاری)<textarea v-model="note" maxlength="1000" :disabled="locked"/></label><button class="submit" :disabled="busy||(!pending&&!valid)" @click="submit">{{busy?'در حال ثبت…':pending?'تلاش مجدد با همین درخواست':'ثبت درخواست سفارش تولید'}}</button><p v-if="message" role="alert">{{message}}</p></section>
  </template>
  <section v-else class="card success"><h2>درخواست دریافت شد</h2><p>{{message}}</p><p>شناسه پیگیری: <bdi>{{receipt}}</bdi></p><NuxtLink to="/" class="back">بازگشت به فروشگاه</NuxtLink></section>
 </main>
</template>
<style scoped>
.order-page{max-width:640px;margin:auto;padding:16px 12px 40px;color:#23483d;background:#f3f8f5;min-height:100vh;box-sizing:border-box;font:inherit}.back{display:inline-flex;align-items:center;color:#166b54;min-height:44px;text-decoration:none;font-weight:700}.card{background:white;border:1px solid #d5e6db;border-radius:12px;padding:20px;margin:12px 0;box-shadow:0 2px 6px #173f3410}.title{border-top:7px solid #166b54}.title h1{font-size:1.55rem;margin:0 0 8px}.title p{margin:0 0 8px;color:#527366}.card h2{margin:0 0 12px;font-size:1.1rem}.order-page label{display:grid;gap:6px;margin:12px 0;color:#345a4b;font-size:.93rem}.order-page input,.order-page select,.order-page textarea{min-width:0;width:100%;box-sizing:border-box;min-height:47px;border:1px solid #b7d3c3;border-radius:8px;padding:9px;font:inherit;font-size:16px;background:white}.order-page button{min-height:44px;padding:9px 16px;border:0;border-radius:8px;background:#166b54;color:white;font:inherit;font-weight:700;cursor:pointer}.order-page button:disabled{opacity:.5;cursor:default}.line{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(100px,.8fr) auto;align-items:center;gap:9px;border-bottom:1px solid #e1ece5;padding:8px 0}.line strong,.line small{display:block;overflow-wrap:anywhere}.line label{margin:0}.order-page .remove{background:#f7eeee;color:#8f3939}.submit{width:100%;margin-top:16px}.success{background:#e8f5eb;color:#166b54}.trap{position:absolute!important;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden}.order-page summary{cursor:pointer;color:#166b54;font-weight:700}.order-page button:focus-visible,.order-page input:focus-visible,.order-page select:focus-visible{outline:2px solid #166b54;outline-offset:2px}@media(max-width:480px){.card{padding:15px}.line{grid-template-columns:minmax(0,1fr) 90px}.line .remove{grid-column:2;padding:6px}.line label{font-size:.77rem}.order-page{padding:10px 8px 30px}}
</style>
