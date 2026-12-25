<script setup>
import {computed,ref,onMounted} from 'vue'
import {tehranToday,digits} from '../shared/saba-survey.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
definePageMeta({path:'/dashboard/saba-product-targets'})
useHead({title:'هدف تولید کالاها',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),endpoint='/api/planning/saba-product-targets',today=tehranToday().slice(0,7)
const shop=ref(route.query.workshop==='2'?'2':'1'),month=ref(typeof route.query.month==='string'&&/^14\d{2}\/\d{2}$/.test(route.query.month)?route.query.month:today)
const emptyState=()=>({shop:shop.value,month:month.value,revision:0,rows:[],catalog:[],closed:[]})
const state=ref(emptyState()),accessState=ref('checking')
const draft=ref({}),search=ref(''),filter=ref('eligible'),category=ref(''),page=ref(1),busy=ref(false),message=ref(''),edits=ref(false)
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(v)
function hydrate(){
 const old=new Map(state.value.rows.map(r=>[r.code,r.quantity]))
 draft.value=Object.fromEntries(state.value.catalog.filter(g=>g.eligible).map(g=>[g.code,old.has(g.code)?String(old.get(g.code)):month.value<today||g.capacity?.suggested==null?'':String(g.capacity.suggested)]))
 edits.value=false;page.value=1
}
const categories=computed(()=>[...new Set(state.value.catalog.map(g=>g.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa')))
const filtered=computed(()=>{
 let list=state.value.catalog.filter(g=>(!category.value||g.group===category.value)&&(filter.value==='all'||filter.value==='eligible'&&g.eligible||filter.value==='other'&&!g.eligible||filter.value==='target'&&g.eligible&&draft.value[g.code]!==''||filter.value==='shop'&&g.shop===shop.value))
 const q=digits(search.value).trim()
 if(q){const direct=list.filter(g=>String(g.code).includes(q));const ranked=rankProducts(list,q,{limit:list.length});const matches=Array.isArray(ranked)?ranked:[];const ids=new Set(direct.map(g=>g.code));list=[...direct,...matches.filter(g=>!ids.has(g.code))]}
 return list
})
const pageCount=computed(()=>Math.max(1,Math.ceil(filtered.value.length/40))),shown=computed(()=>filtered.value.slice((page.value-1)*40,page.value*40))
const targetCount=computed(()=>Object.values(draft.value).filter(x=>String(x).trim()!=='').length)
const isPast=computed(()=>month.value<today)
async function load(){
 busy.value=true;message.value=''
 try{const x=await $fetch(endpoint,{query:{workshop:shop.value,month:month.value,catalog:'1'},retry:0,cache:'no-store'});if(x.shop!==shop.value||x.month!==month.value)throw Error('scope');if(x.canManage!==true)throw Object.assign(Error('forbidden'),{statusCode:403});state.value=x;hydrate();accessState.value='ready'}
 catch(e){const status=e?.statusCode??e?.response?.status;if(status===401||status===403){state.value=emptyState();draft.value={};accessState.value='denied';message.value='برای مشاهده هدف‌ها، با حساب مدیر تولید وارد شوید.'}else{if(accessState.value!=='ready')accessState.value='error';message.value='فهرست کالا موقتاً دریافت نشد؛ اتصال یا ماه را بررسی کنید.';shop.value=state.value.shop;month.value=state.value.month}}
 finally{busy.value=false}
}
onMounted(load)
function changeScope(){
 month.value=digits(month.value).trim().replace('-','/')
 if(edits.value&&!confirm('تغییرات ذخیره نشده است. ماه یا کارگاه را عوض کنیم؟')){shop.value=state.value.shop;month.value=state.value.month;return}
 load()
}
function changed(){edits.value=true}
async function save(){
 if(busy.value||isPast.value||accessState.value!=='ready')return
 const rows=state.value.catalog.filter(g=>g.eligible&&String(draft.value[g.code]??'').trim()!=='').map(g=>({code:g.code,unit:g.basis,quantity:digits(draft.value[g.code]).trim()}))
 busy.value=true;message.value=''
 try{const x=await $fetch(endpoint,{method:'PUT',query:{workshop:shop.value,month:month.value},body:{expectedRevision:state.value.revision,rows},retry:0})
 state.value={...state.value,...x};hydrate();message.value=fa(rows.length)+' هدف ذخیره شد؛ برنامه تولید از این اهداف استفاده می‌کند.'}
 catch(e){const status=e?.statusCode??e?.response?.status;if(status===401||status===403){state.value=emptyState();draft.value={};accessState.value='denied'}message.value=e?.data?.statusMessage||'هدف‌ها ذخیره نشدند. دوباره تلاش کنید.'}
 finally{busy.value=false}
}
function shownGoal(g){return state.value.rows.find(r=>r.code===g.code)?.quantity}
function risk(g){const n=Number(digits(draft.value[g.code]??''));return g.confirmedDemand!=null&&String(draft.value[g.code]??'').trim()!==''&&Number.isFinite(n)&&n<g.confirmedDemand}
</script>
<template>
 <main dir="rtl" class="targets">
  <nav><NuxtLink to="/production">برنامه تولید</NuxtLink><NuxtLink to="/dashboard/planning">میز کار مدیریت</NuxtLink></nav>
  <h1>هدف تولید کالاها</h1>
  <p v-if="accessState==='checking'" role="status">در حال دریافت فهرست…</p><p v-else-if="accessState==='denied'" role="alert">دسترسی مدیر تولید لازم است. <NuxtLink to="/login">ورود به حساب</NuxtLink></p><p v-else-if="accessState==='error'" role="alert">{{message}} <button @click="load">تلاش مجدد</button></p><template v-else><p>هدف پیشنهادی، میانگین حداقل و حداکثر ظرفیت ماهانه ثبت‌شده است. در صورت نبود سابقه کافی، هدف خالی است. هدف تولید با سفارش مشتری جمع نمی‌شود.</p>
  <section class="controls"><label>ماه شمسی<input v-model="month" dir="ltr" @change="changeScope" :disabled="busy" placeholder="۱۴۰۵/۱۰"></label><label>کارگاه<select v-model="shop" @change="changeScope" :disabled="busy"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label><label>جستجوی کالا<input v-model="search" @input="page=1" placeholder="نام، مدل یا کد کالا"></label><label>فیلتر<select v-model="filter" @change="page=1"><option value="all">همه کالاها</option><option value="eligible">قابل تعیین هدف</option><option value="target">دارای هدف</option><option value="shop">کالاهای این کارگاه</option><option value="other">مواد، برش و سایر</option></select></label><label>گروه کالا<select v-model="category" @change="page=1"><option value="">همه گروه‌ها</option><option v-for="g in categories" :key="g">{{g}}</option></select></label></section>
  <div class="summary"><span>{{fa(filtered.length)}} از {{fa(state.catalog.length)}} کالا</span><strong>{{fa(targetCount)}} هدف قابل ذخیره</strong><span>نسخه {{fa(state.revision)}}</span></div>
  <p v-if="isPast">ماه گذشته فقط خواندنی است.</p>
  <div class="table-wrap"><table><thead><tr><th>کالا و کد</th><th>گروه / کارگاه</th><th>واحد</th><th>حداقل ظرفیت</th><th>حداکثر ظرفیت</th><th>سفارش قطعی</th><th>هدف ماه</th></tr></thead><tbody><tr v-for="g in shown" :key="g.code"><td><strong>{{g.name}}</strong><small dir="ltr">{{g.code}}</small><small v-if="g.model&&g.model!==g.name">{{g.model}}</small><NuxtLink v-if="g.eligible" :to="{path:'/dashboard/saba-hourly-capacity',query:{workshop:shop,month,code:g.code,unit:g.basis,stage:'finished'}}">ظرفیت ساعتی</NuxtLink></td><td>{{g.group||g.kind}}<small>{{g.shop?'کارگاه '+fa(Number(g.shop)):g.kind}}</small></td><td>{{g.basis||g.unit||'—'}}</td><td>{{fa(g.capacity?.minimum)}}</td><td>{{fa(g.capacity?.maximum)}}<small v-if="g.capacity?.observedMonths?.length">برآورد سوابق</small></td><td>{{fa(g.confirmedDemand)}}</td><td v-if="g.eligible"><input v-model="draft[g.code]" @input="changed" inputmode="numeric" :disabled="busy||isPast" :aria-label="'هدف '+g.name" placeholder="نامعلوم"><small v-if="shownGoal(g)!=null">ذخیره‌شده: {{fa(shownGoal(g))}}</small><small v-else-if="g.capacity?.suggested!=null">پیشنهادی</small><small v-else>نیازمند داده</small><small v-if="risk(g)" class="risk">کمتر از سفارش قطعی</small></td><td v-else><small>قابل تعیین نیست</small></td></tr></tbody></table><p v-if="!shown.length">کالایی پیدا نشد.</p></div>
  <div class="pagination"><button @click="page--" :disabled="page<=1">قبلی</button><span>{{fa(page)}} از {{fa(pageCount)}}</span><button @click="page++" :disabled="page>=pageCount">بعدی</button></div>
  <footer><button :disabled="busy||isPast" @click="save">ذخیره اهداف و اعمال در برنامه تولید</button><p role="status">{{message}}</p></footer></template>
 </main>
</template>
<style scoped>
.targets{max-width:1180px;margin:auto;padding:16px;color:#16473f;background:#f6faf8;min-height:100vh}.targets h1{font-size:clamp(22px,4vw,32px)}nav,.summary,.pagination{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}nav a{color:#17665c}.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;padding:12px;background:white;border-radius:12px}.controls label{display:grid;gap:5px}.targets input,.targets select{min-width:0;width:100%;padding:10px;box-sizing:border-box;border:1px solid #cfe0d9;border-radius:8px;background:white}.summary{padding:14px 0}.table-wrap{overflow:auto;background:white;border:1px solid #dfece7;border-radius:12px}table{width:100%;border-collapse:collapse;min-width:760px;text-align:right}th,td{padding:10px;border-bottom:1px solid #e4eee9;vertical-align:top}th{background:#e8f4ec;color:#225a47}td:first-child{min-width:200px}td:last-child{min-width:150px}small{display:block;color:#56746a}.risk{color:#a32b31;font-weight:700}.pagination{justify-content:center;padding:12px}button{border:0;border-radius:9px;padding:12px;background:#166c57;color:white;font-weight:700;cursor:pointer}button:disabled{opacity:.55}footer{position:sticky;bottom:0;background:#f6faf8;padding:10px 0}footer p{margin:4px 0}
</style>
