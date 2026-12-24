<script setup>
import {computed,ref,onMounted} from 'vue'
import {solar,digits,tehranToday} from '../shared/saba-survey.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
definePageMeta({path:'/dashboard/saba-daily-production-orders'})
useHead({title:'ثبت سفارش تولید صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),date=solar(typeof route.query.date==='string'?route.query.date:''),workshop=typeof route.query.workshop==='string'?route.query.workshop:''
const state=ref('checking'),editable=ref(false),catalog=ref([]),lines=ref([]),revision=ref(0),search=ref(''),product=ref(''),amount=ref(''),busy=ref(false),message=ref(''),success=ref(false)
const fa=n=>new Intl.NumberFormat('fa-IR').format(n)
const faDate=v=>String(v||'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const qty=v=>{const n=Number(digits(String(v)).trim());return Number.isSafeInteger(n)&&n>=1&&n<=1000000?n:null}
const choices=computed(()=>rankProducts(catalog.value.filter(g=>!lines.value.some(r=>r.code===String(g.code))),search.value))
const picked=computed(()=>choices.value.find(g=>String(g.code)===product.value))
async function load(){
 if(!date||!['1','2'].includes(workshop)){state.value='invalid';return}
 state.value='checking';message.value='';success.value=false
 try{
  const [saved,goods]=await Promise.all([$fetch('/api/admin/saba-daily-production-order',{query:{date,workshop},cache:'no-store',retry:0}),$fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})])
  if(saved.date!==date||saved.workshop!==workshop||!Array.isArray(goods.rows))throw Error('scope')
  catalog.value=goods.rows.filter(g=>String(g.shop)===workshop&&['عدد','ست'].includes(g.basis))
  editable.value=saved.editable===true
  revision.value=saved.order?.revision??0
  lines.value=(saved.order?.lines??[]).map(r=>({...r,quantity:String(r.quantity)}))
  state.value='ready'
 }catch{state.value='denied'}
}
onMounted(load)
function add(){
 if(!editable.value||!picked.value||qty(amount.value)===null)return
 const g=picked.value;lines.value.push({code:String(g.code),name:g.name,unit:g.basis,quantity:String(qty(amount.value))})
 product.value='';search.value='';amount.value='';success.value=false;message.value=''
}
const valid=computed(()=>editable.value&&lines.value.length>0&&lines.value.every(r=>qty(r.quantity)!==null))
async function save(){
 if(busy.value||!valid.value)return
 busy.value=true;message.value='';success.value=false
 try{
  const result=await $fetch('/api/admin/saba-daily-production-order',{method:'PUT',body:{date,workshop,expectedRevision:revision.value,lines:lines.value.map(r=>({code:r.code,quantity:qty(r.quantity)}))},retry:0})
  if(result.date!==date||result.workshop!==workshop||!result.order)throw Error('scope')
  revision.value=result.order.revision;lines.value=result.order.lines.map(r=>({...r,quantity:String(r.quantity)}));success.value=true;message.value='سفارش تولید ثبت شد.'
 }catch(e){message.value=e?.data?.statusMessage||'ثبت نشد؛ دوباره تلاش کنید.'}
 finally{busy.value=false}
}
const backLink=computed(()=>'/production?workshop='+encodeURIComponent(workshop)+'&date='+encodeURIComponent(date||tehranToday()))
</script>
<template>
 <main class="order-form" dir="rtl">
  <NuxtLink class="back" :to="backLink">بازگشت به برنامه تولید</NuxtLink>
  <header class="card title"><h1>ثبت سفارش تولید</h1><p>کارگاه {{faDate(workshop)}} · <bdi dir="ltr">{{faDate(date)}}</bdi></p></header>
  <p v-if="state==='checking'" class="card" role="status">در حال دریافت فرم…</p>
  <p v-else-if="state==='invalid'" class="card">روز کاری را از تقویم انتخاب کنید.</p>
  <p v-else-if="state==='denied'" class="card" role="alert">فرم دریافت نشد؛ دسترسی مدیر یا اتصال را بررسی کنید. <button @click="load">تلاش مجدد</button></p>
  <template v-else>
   <p v-if="!editable" class="card notice">این روز قابل ثبت سفارش نیست.</p>
   <section v-if="editable" class="card">
    <h2>افزودن محصول</h2>
    <label>جستجوی محصول<input v-model="search" @input="product=''" placeholder="نام، مدل یا مشخصات" type="search"></label>
    <label>محصول<select v-model="product"><option value="">انتخاب کنید</option><option v-for="g in choices" :key="g.code" :value="g.code">{{g.name}} · {{g.basis}}</option></select></label>
    <label>تعداد {{picked?.basis||''}}<input v-model="amount" inputmode="numeric" placeholder="تعداد سفارش"></label>
    <button type="button" class="add" :disabled="!picked||qty(amount)===null||busy" @click="add">افزودن محصول</button>
   </section>
   <section class="card">
    <h2>محصولات سفارش</h2>
    <p v-if="!lines.length">محصولی اضافه نشده است.</p>
    <div v-for="(r,i) in lines" :key="r.code" class="line"><div><strong>{{r.name}}</strong><small>کد {{r.code}}</small></div><label>تعداد {{r.unit}}<input v-model="r.quantity" inputmode="numeric" :disabled="!editable||busy" @input="success=false;message=''"></label><button v-if="editable" type="button" class="remove" :disabled="busy" @click="lines.splice(i,1);success=false">حذف</button></div>
    <button v-if="editable" type="button" class="submit" :disabled="!valid||busy" @click="save">{{busy?'در حال ثبت…':'ثبت سفارش تولید'}}</button>
    <p v-if="message" :class="['result',success?'success':'notice']" role="status">{{message}}</p>
    <NuxtLink v-if="success" :to="backLink" class="back done">مشاهده برنامه تولید</NuxtLink>
   </section>
  </template>
 </main>
</template>
<style scoped>
.order-form{max-width:620px;margin:auto;padding:16px 12px 40px;color:#23483d;background:#f2f7f4;min-height:100vh;box-sizing:border-box;font:inherit}.back{display:inline-flex;align-items:center;color:#166b54;min-height:44px;text-decoration:none;font-weight:700}.card{background:white;border:1px solid #d5e6db;border-radius:12px;padding:20px;margin:12px 0;box-shadow:0 2px 6px #173f3410}.title{border-top:7px solid #166b54}.title h1{font-size:1.55rem;margin:0 0 8px}.title p{margin:0;color:#527366}.card h2{margin:0 0 12px;font-size:1.1rem}.order-form label{display:grid;gap:6px;margin:12px 0;color:#345a4b;font-size:.93rem}.order-form input,.order-form select{min-width:0;width:100%;box-sizing:border-box;min-height:47px;border:1px solid #b7d3c3;border-radius:8px;padding:9px;font:inherit;font-size:16px;background:white}.order-form button{min-height:44px;padding:9px 16px;border:0;border-radius:8px;background:#166b54;color:white;font:inherit;font-weight:700;cursor:pointer}.order-form button:disabled{opacity:.5;cursor:default}.order-form button:focus-visible,.order-form input:focus-visible,.order-form select:focus-visible{outline:2px solid #166b54;outline-offset:2px}.line{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(100px,.8fr) auto;align-items:center;gap:9px;border-bottom:1px solid #e1ece5;padding:8px 0}.line strong,.line small{display:block;overflow-wrap:anywhere}.line small{color:#648174;font-size:.73rem}.line label{margin:0}.order-form .remove{background:#f7eeee;color:#8f3939}.submit{width:100%;margin-top:16px}.notice{color:#923e39;background:#fff2ef}.result{padding:10px;border-radius:8px;margin:12px 0 0}.success{background:#e8f5eb;color:#166b54}.done{margin-top:8px}@media(max-width:480px){.card{padding:15px}.line{grid-template-columns:minmax(0,1fr) 90px}.line .remove{grid-column:2;padding:6px}.line label{font-size:.77rem}.order-form{padding:10px 8px 30px}}
</style>
