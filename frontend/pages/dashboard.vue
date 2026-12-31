<script setup>
import OwnerEnrollmentNotice from '../components/OwnerEnrollmentNotice.vue'
import OwnerUserDirectory from '../components/OwnerUserDirectory.vue'
import {safeProductionReturn} from '../shared/saba-production-login.mjs'
import {clearOperatorDrafts} from '../shared/saba-operator-draft.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import ProductPhotoPreview from '../components/ProductPhotoPreview.vue'
import {parseRegistrationSheets} from '../utils/registration-import'
// Operational dashboard by default. Demo mode is explicit and never authorizes private APIs.
const demoMode=useRoute().query.mode==='demo'
const dashboardRoute=useRoute()
const productionReturn=dashboardRoute.query.mode==='owner'?safeProductionReturn(dashboardRoute.query.production_return):null
const {data:account,error:authError}=demoMode?{data:ref({role:'admin',name:'مدیر آزمایشی'}),error:ref(null)}:await useFetch('/api/admin/session',{key:'meditoos-dashboard-account'})
if(!demoMode&&productionReturn&&account.value?.role==='admin')await navigateTo(productionReturn,{replace:true})
const demoCatalog=[{id:900001,name:'گان پزشکی (نمونه)',kind:'goods',group:'گان',visible:true,featured:false,price_rial:null,customer:{name:'گان پزشکی (نمونه)',group:'گان',specs:[]}}]
const demoReport={orders:[],counts:[],customers:0}
async function requestApi(path,options){
 if(!demoMode)return $fetch(path,options)
 const body=options?.body||{}
 if(path==='/api/admin/orders')return structuredClone(demoReport)
 if(path==='/api/admin/catalog')return JSON.parse(JSON.stringify(demoCatalog))
 if(path==='/api/admin/catalog-visibility'){const p=demoCatalog.find(x=>x.id===body.id);if(!p)throw Error('کالا یافت نشد');p.visible=!!body.visible;p.featured=!!body.featured;return {visible:p.visible,featured:p.featured}}
 if(path==='/api/admin/catalog-product'){const p=demoCatalog.find(x=>x.id===body.id);if(!p)throw Error('کالا یافت نشد');p.profile=body.profile;p.price_rial=body.price_rial;p.customer={...p.customer,...body.profile};return {profile:p.profile,price_rial:p.price_rial,customer:p.customer}}
 throw Error('این عملیات فقط در نسخه عملیاتی قابل انجام است.')
}
const adminEmail=ref(''),adminPassword=ref(''),adminLoginBusy=ref(false),adminLoginNotice=ref(''),adminShowPassword=ref(false)
async function adminLogin(){
 if(adminLoginBusy.value)return
 adminLoginNotice.value='';adminLoginBusy.value=true
 try{
  if(!globalThis.crypto?.subtle)throw Error('برای ورود از مرورگر امن استفاده کنید.')
  const email=adminEmail.value.trim().toLowerCase()
  const challenge=await requestApi('/dashboard/imed-manager/api/login/challenge',{method:'POST',body:{email}})
  if(!challenge?.salt||!/^[a-f0-9]{64}$/.test(challenge.nonce)||challenge.iterations!==310000)throw Error('پاسخ ورود نامعتبر است؛ دوباره تلاش کنید.')
  const enc=new TextEncoder()
  const base=await crypto.subtle.importKey('raw',enc.encode(adminPassword.value),'PBKDF2',false,['deriveBits'])
  const derived=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(challenge.salt),iterations:challenge.iterations,hash:'SHA-256'},base,256)
  const key=await crypto.subtle.importKey('raw',derived,{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const proof=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(challenge.nonce))),x=>x.toString(16).padStart(2,'0')).join('')
  const result=await requestApi('/dashboard/imed-manager/api/login',{method:'POST',body:{email,nonce:challenge.nonce,proof}})
  if(result?.role!=='admin')throw Error('دسترسی مدیر تأیید نشد.')
  adminPassword.value=''
  const verified=await requestApi('/api/admin/session')
  if(verified?.role!=='admin')throw Error('نشست مدیر تأیید نشد؛ دوباره وارد شوید.')
  window.location.replace(productionReturn??(dashboardRoute.query.tab==='staff'?'/dashboard?mode=owner&tab=staff&pending=1':'/dashboard?mode=owner'))
 }catch(e){const status=e.statusCode||e.response?.status;adminLoginNotice.value=status===401?'ایمیل یا رمز عبور مدیر اشتباه است یا درخواست ورود منقضی شده.':status===403?'دسترسی مدیر لازم است.':status>=500?'سرویس ورود مدیریت در دسترس نیست؛ دوباره تلاش کنید.':'ورود انجام نشد. اتصال اینترنت و اطلاعات حساب مدیر را بررسی کنید.'}finally{adminLoginBusy.value=false}
}
const mobileNav=ref(false),navPanel=ref(null),navClose=ref(null),heading=ref(null)
let openedBy=null, mobileViewport=null
async function toggleMenu(event){
 if(mobileNav.value){closeMenu();return}
 openedBy=event.currentTarget
 mobileNav.value=true
 await nextTick()
 navClose.value?.focus()
}
async function closeMenu(useHeading=false){
 if(!mobileNav.value)return
 mobileNav.value=false
 const trigger=openedBy
 openedBy=null
 await nextTick()
 if(useHeading)heading.value?.focus({preventScroll:true})
 else if(trigger?.isConnected&&trigger.getClientRects().length)trigger.focus()
}
function navKeys(event){
 if(!mobileNav.value)return
 if(event.key==='Escape'){event.preventDefault();closeMenu();return}
 if(event.key!=='Tab')return
 const all=Array.from(navPanel.value?.querySelectorAll('a[href],button:not([disabled]),summary')||[])
  .filter(node=>node.getClientRects().length>0)
 const first=all.at(0),last=all.at(-1)
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
}
function onMenuResize(event){if(!event.matches)closeMenu()}

const tab=ref(!demoMode&&dashboardRoute.query.tab==='staff'?'staff':'overview'),search=ref(''),statusFilter=ref('all'),loading=ref(false),message=ref(''),report=ref(null),products=ref([]),productError=ref(false)
const menus=[{id:'overview',icon:'▦',name:'نمای کلی'},{id:'orders',icon:'▤',name:'سفارش‌های مشتریان'},{id:'products',icon:'◇',name:'محصولات صبا'},{id:'registrations',icon:'▣',name:'به‌روزرسانی GTIN و IRC'},{id:'customers',icon:'◎',name:'مشتریان'},{id:'staff',icon:'◎',name:'مدیریت کاربران'},{id:'features',icon:'＋',name:'قابلیت جدید'}]
const salesMenu=menus.filter(m=>['overview','orders','products','customers'].includes(m.id))
const sbLinkGroups=[
 {title:'کارهای مدیریتی',items:[
  {text:'پیام‌ها و درخواست‌ها',href:'/contact/todo',icon:'✉',messages:true},
  {text:'CMS',href:'/dashboard/cms',icon:'▦'}
 ]}
]
const statusName=s=>({pending:'در انتظار بررسی',approved:'تأیید شده',cancelled:'لغو شده'}[s]||s)
const num=n=>Number(n||0).toLocaleString('fa-IR')
const counts=computed(()=>Object.fromEntries((report.value?.counts||[]).map(x=>[x.status,x.n])))
const total=computed(()=>Object.values(counts.value).reduce((a,b)=>a+b,0))
const stats=computed(()=>[{label:'کل سفارش‌ها',value:report.value?num(total.value):'—',hint:'مشاهده همه سفارش‌ها',target:'orders',icon:'▤'},{label:'در انتظار بررسی',value:report.value?num(counts.value.pending):'—',hint:'نیازمند اقدام مدیر',target:'orders',filter:'pending',icon:'◷'},{label:'محصولات',value:productError.value?'—':num(products.value.filter(p=>p.kind==='goods').length),hint:'کالاهای فعال سپیدار',target:'products',icon:'◇'},{label:'مشتریان',value:report.value?num(report.value.customers):'—',hint:'حساب‌های ثبت‌شده',target:'customers',icon:'◎'}])
const filtered=computed(()=>(report.value?.orders||[]).filter(o=>(statusFilter.value==='all'||o.status===statusFilter.value)&&[o.id,o.name,o.email,...o.items.map(i=>i.name)].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())))
const catalogFilter=ref('all')
const productList=computed(()=>rankProducts(products.value.filter(p=>catalogFilter.value==='all'||p.kind===catalogFilter.value),search.value))
function choose(t){tab.value=t;search.value='';statusFilter.value='all';closeMenu(true)}
let dataEpoch=0
async function load(){dataEpoch++;if(loading.value)return;loading.value=true;message.value='';const results=await Promise.allSettled([requestApi('/api/admin/orders'),requestApi('/api/admin/catalog')]);if(results[0].status==='fulfilled')report.value=results[0].value;else message.value='دریافت سفارش‌ها انجام نشد. نشست مدیر یا ارتباط را بررسی کنید.';productError.value=results[1].status==='rejected';if(!productError.value)products.value=results[1].value;loading.value=false}
const featureAreas=['فروشگاه مدیتوس','تولیدیار صبا','پنل مدیریت','لیبل و ثبت کالا','سایر بخش‌ها']
const featurePriorities=['عادی','مهم','فوری']
const featureForm=ref({area:'فروشگاه مدیتوس',title:'',description:'',priority:'عادی',publish:false})
const featureBusy=ref(false),featureNotice=ref(''),featureError=ref(false)
let featureAttempt=null
async function submitFeature(){
 if(featureBusy.value)return
 featureNotice.value='';featureError.value=false
 const f=featureForm.value,title=f.title.trim(),description=f.description.trim()
 if(!featureAreas.includes(f.area)||!featurePriorities.includes(f.priority)||title.length<3||title.length>100||description.length<5||description.length>1700){featureError.value=true;featureNotice.value='عنوان ۳ تا ۱۰۰ و توضیحات ۵ تا ۱۷۰۰ نویسه لازم است.';return}
 if(demoMode){featureNotice.value='پیش‌نمایش آزمایشی؛ هیچ درخواستی ذخیره یا ارسال نشد.';return}
 if(account.value?.role!=='admin'){featureError.value=true;featureNotice.value='ابتدا وارد حساب مدیر شوید.';return}
 const text='نوع: قابلیت جدید\nعنوان: '+title+'\nاولویت: '+f.priority+'\nشرح: '+description
 const payload=JSON.stringify([f.area,text,f.publish])
 if(!featureAttempt||featureAttempt.payload!==payload)featureAttempt={payload,key:crypto.randomUUID()}
 featureBusy.value=true
 try{
  const body=new URLSearchParams({area:f.area,message:text,key:featureAttempt.key})
  if(f.publish)body.set('public_todo','1')
  const response=await fetch('/contact',{method:'POST',credentials:'same-origin',body,redirect:'error'})
  const doc=new DOMParser().parseFromString(await response.text(),'text/html')
  const ticket=doc.querySelector('article bdi')?.textContent?.trim()
  if(!response.ok||doc.querySelector('article h1')?.textContent?.trim()!=='پیشنهاد شما ثبت شد'||ticket!==featureAttempt.key.slice(0,8).toUpperCase())throw Error('not confirmed')
  featureNotice.value='درخواست ثبت شد. شماره پیگیری: '+ticket
  featureAttempt=null
  featureForm.value={area:f.area,title:'',description:'',priority:'عادی',publish:false}
  refreshSupport().catch(()=>{})
 }catch{featureError.value=true;featureNotice.value='ثبت تأیید نشد. دوباره با همین اطلاعات تلاش کنید یا صندوق درخواست‌ها را بررسی کنید.'}
 finally{featureBusy.value=false}
}
const orderBusy=ref(null),orderNotice=ref('')
const quoteAmount=ref({}), quoteDays=ref({}), quoteBusy=ref(null)
async function saveOrderQuote(o){dataEpoch++;
 if(demoMode||quoteBusy.value||o.status!=='approved'||o.quote_amount_rial!=null)return
 const amount=Number(quoteAmount.value[o.id]), days=Number(quoteDays.value[o.id]??3)
 if(!Number.isSafeInteger(amount)||amount<10||amount>1e12||amount%10!==0||!Number.isInteger(days)||days<1||days>30){orderNotice.value='مبلغ صحیح ریالی را به مضرب ۱۰ و اعتبار ۱ تا ۳۰ روز وارد کنید.';return}
 if(!window.confirm('مبلغ نهایی این درخواست '+num(amount)+' ریال با اعتبار '+num(days)+' روز ثبت شود؟ مبلغ بعد از ثبت تغییر نمی‌کند و این کار پرداخت نیست.'))return
 quoteBusy.value=o.id;orderNotice.value=''
 try{await requestApi('/api/admin/order-quote',{method:'POST',body:{id:o.id,amountRial:amount,validDays:days}});await load();notifyVisibleLiveChange('storefront');orderNotice.value='مبلغ نهایی ثبت شد. پرداختی انجام نشده است.'}
 catch(e){orderNotice.value=e?.statusCode===409?'مبلغ قابل ثبت نیست؛ فهرست خودکار بررسی می‌شود.':'ثبت مبلغ تأیید نشد. وضعیت درخواست را دوباره بررسی کنید.'}
 finally{quoteBusy.value=null}
}

async function reviewOrder(o,status){dataEpoch++;if(orderBusy.value!==null||o.status!=='pending')return;if(!window.confirm(status==='approved'?'تأیید درخواست خرید؟ این کار به معنی پرداخت یا ارسال نیست.':'لغو این درخواست خرید؟'))return;orderBusy.value=o.id;orderNotice.value='';try{await requestApi('/api/admin/order-status',{method:'POST',body:{id:o.id,status}});await load();notifyVisibleLiveChange('storefront');orderNotice.value='وضعیت درخواست ذخیره شد.'}catch(e){orderNotice.value='وضعیت تغییر نکرد؛ فهرست درخواست‌ها خودکار بررسی می‌شود.'}finally{orderBusy.value=null}}
async function signOut(){if(demoMode){await navigateTo('/');return}try{await requestApi('/dashboard/imed-manager/api/logout',{method:'POST'});clearOperatorDrafts();await navigateTo('/',{external:true})}catch{message.value='خروج انجام نشد.'}}
const registrationRows=ref([]),registrationSource=ref(''),registrationPreview=ref([]),registrationBusy=ref(false),registrationMessage=ref(''),registrationConfirmed=ref(false),catalogBusy=ref(null),catalogNotice=ref('')
const regStatus=s=>({approved:'تأیید نهایی',pending:'در انتظار تأیید',cancelled:'ابطال‌شده'}[s]||'نامشخص')
const registrationList=computed(()=>products.value.filter(p=>p.kind==='gtin'&&[p.name,p.gtin,p.irc_code,p.ir_code].filter(Boolean).join(' ').includes(search.value.trim())))
const importErrors=computed(()=>registrationPreview.value.filter(p=>p.errors.length).length)
async function selectExcel(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;registrationPreview.value=[];registrationRows.value=[];registrationConfirmed.value=false;registrationMessage.value='';if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024){registrationMessage.value='فایل xlsx تا حجم ۵ مگابایت انتخاب کنید.';return}registrationBusy.value=true;try{const {default:readExcel}=await import('read-excel-file/browser');const rows=parseRegistrationSheets(await readExcel(file));registrationRows.value=rows;registrationSource.value=file.name;const result=await requestApi('/api/admin/catalog-import',{method:'POST',body:{source:file.name,rows,apply:false}});registrationPreview.value=result.preview;registrationMessage.value='پیش‌نمایش آماده است. هنوز چیزی ذخیره نشده است.'}catch(e){registrationMessage.value='فایل خوانده نشد. عنوان ستون‌ها را با نمونهٔ اکسل مقایسه کنید.'}finally{registrationBusy.value=false}}
async function applyRegistration(){dataEpoch++;if(registrationBusy.value||!registrationConfirmed.value||!registrationPreview.value.length||importErrors.value)return;registrationBusy.value=true;try{const r=await requestApi('/api/admin/catalog-import',{method:'POST',body:{source:registrationSource.value,rows:registrationRows.value,apply:true}});registrationMessage.value=r.count+' ردیف در کاتالوگ عملیاتی ذخیره شد؛ محصولات جدید تا انتخاب مدیر منتشر نمی‌شوند.';registrationPreview.value=[];registrationRows.value=[];registrationConfirmed.value=false;await load();notifyVisibleLiveChange('storefront')}catch(e){registrationMessage.value='ذخیره انجام نشد. پیش‌نمایش حفظ شد.'}finally{registrationBusy.value=false}}
async function setVisibility(p,visible,featured){dataEpoch++;if(catalogBusy.value!==null)return;catalogBusy.value=p.id;catalogNotice.value='';try{const r=await requestApi('/api/admin/catalog-visibility',{method:'POST',body:{id:p.id,visible,featured}});p.visible=r.visible;p.featured=r.featured;catalogNotice.value='تنظیم نمایش '+p.name+' ذخیره شد.';notifyVisibleLiveChange('storefront')}catch(e){catalogNotice.value='ذخیره نشد؛ وضعیت قبلی حفظ شد.'}finally{catalogBusy.value=null}}
const editProduct=ref(null),profileDraft=ref({}),priceDraft=ref(''),profileBusy=ref(false),profileMessage=ref('')
const editFields=[['name','نام نمایشی'],['group','دسته‌بندی'],['model','مدل'],['color','رنگ'],['size','اندازه / سایز'],['material','جنس'],['usage','نوع مصرف'],['sterility','وضعیت استریل'],['pack','تعداد در بسته جزئی / اجزای ست'],['outer_pack','تعداد در بسته مادر (عدد یا ست؛ فقط عدد، خالی = نامشخص)'],['description','توضیحات کاربردی']]
function openProduct(p){const v=p.customer||p,sp=Object.fromEntries((v.specs||[]).map(s=>[s.label,s.value]));editProduct.value=p;profileDraft.value={name:v.name||p.name,group:v.group||p.group||'سایر محصولات صبا',model:sp['مدل']||'',color:sp['رنگ']||'',size:sp['اندازه']||'',material:sp['جنس']||'',usage:sp['نوع مصرف']||'',sterility:sp['وضعیت استریل']||'',pack:sp['اجزای هر ست']||sp['تعداد در بسته جزئی']||sp['تعداد در بسته']||'',outer_pack:v.outer_pack_count==null?'':String(v.outer_pack_count),description:v.description||''};priceDraft.value=p.price_rial==null?'':String(p.price_rial);profileMessage.value=''}
async function saveProduct(){dataEpoch++;if(profileBusy.value||!editProduct.value)return;let price=priceDraft.value===''?null:Number(priceDraft.value);if(price!==null&&(!Number.isSafeInteger(price)||price<0||price>1000000000000)){profileMessage.value='قیمت ریالی معتبر وارد کنید.';return}profileBusy.value=true;profileMessage.value='';try{const p=editProduct.value;const r=await requestApi('/api/admin/catalog-product',{method:'POST',body:{id:p.id,profile:{...profileDraft.value},price_rial:price}});p.profile=r.profile;p.price_rial=r.price_rial;p.customer=r.customer;catalogNotice.value='مشخصات و قیمت '+r.customer.name+' ذخیره شد.';editProduct.value=null;notifyVisibleLiveChange('storefront')}catch(e){profileMessage.value='ذخیره نشد؛ اطلاعات فرم محفوظ است.'}finally{profileBusy.value=false}}
function downloadTemplate(){const a=document.createElement('a');const blob=new Blob(['\ufeffشناسه درخواست,نام محصول,GTIN,IRC,IR Code,وضعیت\r\n'],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);a.href=url;a.download='GTIN-import-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const supportUnread=ref(null)
async function refreshSupport(){if(demoMode||account.value?.role!=='admin')return;try{const r=await $fetch('/contact/notifications');supportUnread.value=Number.isSafeInteger(r?.unread)&&r.unread>=0?r.unread:null}catch{supportUnread.value=null}}
onMounted(()=>{
 mobileViewport=window.matchMedia('(max-width:700px)')
 mobileViewport.addEventListener('change',onMenuResize)
 if(account.value?.role==='admin'){load();if(!demoMode){refreshSupport()}}
})
onBeforeUnmount(()=>{mobileViewport?.removeEventListener('change',onMenuResize)})
useVisibleLiveRefresh(refreshSupport,{enabled:()=>!demoMode&&account.value?.role==='admin',interval:60000})
const mayReadDashboard=()=>!demoMode&&account.value?.role==='admin'&&!loading.value&&!orderBusy.value&&!quoteBusy.value&&!catalogBusy.value&&!profileBusy.value&&!editProduct.value&&!registrationBusy.value&&!registrationPreview.value.length&&!featureBusy.value
useVisibleLiveRefresh(async()=>{const start=dataEpoch;const results=await Promise.allSettled([requestApi('/api/admin/orders'),requestApi('/api/admin/catalog')]);if(start!==dataEpoch||!mayReadDashboard())return true;const denied=r=>r.status==='rejected'&&[401,403].includes(r.reason?.statusCode??r.reason?.response?.status);if(denied(results[0])||denied(results[1])){report.value=null;products.value=[];productError.value=true;message.value='دسترسی مدیریت تغییر کرده است.';return false}if(results[0].status==='fulfilled')report.value=results[0].value;if(results[1].status==='fulfilled'){products.value=results[1].value;productError.value=false}return results.every(x=>x.status==='fulfilled')},{enabled:mayReadDashboard,interval:120000,scopes:['storefront']})
</script>
<template>
<div v-if="account?.role!=='admin'" class="manager-login" dir="rtl">
 <section class="manager-login-card">
 <a href="/" class="manager-login-back">بازگشت به فروشگاه</a>
 <img src="/meditoos-icon.png" alt="مدیتوس" width="72" height="72">
 <h1>ورود به پنل مدیریت</h1>
 <p>با حساب مجاز وارد شوید.</p><a class="manager-customer-login" :href="'/panel-login'+(productionReturn?'?production_return='+encodeURIComponent(productionReturn):'')">ادامه با ایمیل یا شماره تلفن</a><h2 class="owner-password-heading">ورود مدیر اصلی با رمز عبور</h2>
 <form @submit.prevent="adminLogin">
 <label>ایمیل مدیر<input v-model.trim="adminEmail" type="email" autocomplete="username" required maxlength="254"></label>
 <label>رمز عبور<input v-model="adminPassword" :type="adminShowPassword?'text':'password'" autocomplete="current-password" required maxlength="128"></label>
 <label class="show-admin-password"><input v-model="adminShowPassword" type="checkbox"> نمایش رمز عبور</label>
 <button :disabled="adminLoginBusy">{{adminLoginBusy?'در حال بررسی…':productionReturn?'ورود به تولیدیار صبا':'ورود به داشبورد'}}</button>
 </form>
 <p><a href="/dashboard/imed-manager/forgot-password.html">بازیابی رمز عبور مدیر</a></p><p v-if="adminLoginNotice" role="alert">{{adminLoginNotice}}</p>
 </section>
</div>
<div v-else class="admin-shell">
<aside class="admin-sidebar" aria-label="نوار کناری مدیریت">
 <div class="brand-row"><a class="admin-logo" href="/"><img src="/meditoos-icon.png" alt="" width="42" height="42"><span>مدیتوس<small>پنل مدیریت</small></span></a><button type="button" class="mobile-menu" :aria-expanded="mobileNav" aria-controls="admin-navigation" @click="toggleMenu"><span aria-hidden="true">☰</span> منو</button></div>
 <button v-if="mobileNav" tabindex="-1" class="mobile-nav-backdrop" type="button" aria-label="بستن منو" @click="closeMenu()"></button>
 <nav id="admin-navigation" ref="navPanel" :class="['admin-navigation',{expanded:mobileNav}]" aria-label="منوی مدیریت" @keydown="navKeys">
  <div class="drawer-header"><strong>بخش‌های مدیریت</strong><button ref="navClose" type="button" @click="closeMenu()">بستن <span aria-hidden="true">×</span></button></div>
  <div class="sidebar-group">
   <h2 class="nav-label">فروشگاه</h2>
   <button v-for="m in salesMenu" :key="m.id" type="button" :class="['side-link',{active:tab===m.id}]" :aria-current="tab===m.id?'page':undefined" @click="choose(m.id)"><span class="side-icon" aria-hidden="true">{{m.icon}}</span><span class="side-text">{{m.name}}</span><small v-if="m.id==='orders' && counts.pending>0" class="side-count" :aria-label="num(counts.pending)+' سفارش در انتظار بررسی'">{{num(counts.pending)}}</small></button>
  </div>
  <details v-for="group in (demoMode?[]:sbLinkGroups)" :key="group.title" class="sidebar-group nav-group" :open="group.title==='صبا'||(group.title==='کارهای مدیریتی'&&['registrations','staff'].includes(tab))||undefined">
   <summary>{{group.title}} <span aria-hidden="true">⌄</span></summary>
   <a v-for="m in group.items" :key="m.href" class="side-link" :href="m.href"><span class="side-icon" aria-hidden="true">{{m.icon}}</span><span class="side-text">{{m.text}}</span><small v-if="m.messages && supportUnread>0" class="side-count" :aria-label="num(supportUnread)+' پیام خوانده‌نشده'">{{num(supportUnread)}}</small></a>
   <button v-if="group.title==='کارهای مدیریتی'" type="button" :class="['side-link',{active:tab==='staff'}]" :aria-current="tab==='staff'?'page':undefined" @click="choose('staff')"><span class="side-icon" aria-hidden="true">◎</span><span class="side-text">مدیریت کاربران</span></button>
   <button v-if="group.title==='کارهای مدیریتی'" type="button" :class="['side-link',{active:tab==='registrations'}]" :aria-current="tab==='registrations'?'page':undefined" @click="choose('registrations')"><span class="side-icon" aria-hidden="true">▣</span><span class="side-text">شناسه و ثبت کالا</span></button>
  </details>
  <details v-if="!demoMode" class="nav-group" :open="tab==='features'||undefined">
   <summary>پشتیبانی و ابزارها <span aria-hidden="true">⌄</span></summary>
   <button type="button" :class="['side-link',{active:tab==='features'}]" :aria-current="tab==='features'?'page':undefined" @click="choose('features')"><span class="side-icon" aria-hidden="true">＋</span><span class="side-text">درخواست قابلیت جدید</span></button>
   <a class="side-link" href="/contact"><span class="side-icon" aria-hidden="true">?</span><span class="side-text">تماس با پشتیبانی</span></a>
   <a class="side-link" href="/dashboard/imed-manager"><span class="side-icon" aria-hidden="true">▧</span><span class="side-text">مدیریت آیمد میهن</span></a>
   <a class="side-link" href="/api/admin/android-test-apps"><span class="side-icon" aria-hidden="true">↓</span><span class="side-text">اپ‌های آزمایشی اندروید</span></a>
   <a class="side-link" href="/downloads"><span class="side-icon" aria-hidden="true">↓</span><span class="side-text">دریافت برنامه‌ها</span></a>
  </details>
  <div v-if="demoMode" class="sidebar-group"><h2 class="nav-label">ابزار آزمایشی</h2>
   <button v-for="m in menus.filter(item=>['registrations','features'].includes(item.id))" :key="m.id" type="button" :class="['side-link',{active:tab===m.id}]" :aria-current="tab===m.id?'page':undefined" @click="choose(m.id)"><span class="side-icon" aria-hidden="true">{{m.icon}}</span><span class="side-text">{{m.name}}</span></button>
  </div>
  <div class="side-bottom"><a class="side-link" href="/"><span class="side-icon" aria-hidden="true">↗</span><span class="side-text">مشاهدهٔ فروشگاه</span></a><button type="button" class="side-link logout-link" @click="signOut"><span class="side-icon" aria-hidden="true">⇥</span><span class="side-text">{{demoMode?'بازگشت به فروشگاه':'خروج از مدیریت'}}</span></button></div>
 </nav></aside>
<div class="admin-main" :inert="mobileNav"><div class="admin-top"><div class="page-heading"><small>پنل مدیریت مدیتوس</small><h1 ref="heading" tabindex="-1">{{menus.find(m=>m.id===tab)?.name}}</h1></div><div class="top-actions"><a v-if="!demoMode" href="/contact/todo" class="secondary inbox-action" aria-label="پیام‌های پشتیبانی" title="پیام‌های پشتیبانی"><svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg> پیام‌ها <span v-if="supportUnread!==null" class="message-count" aria-live="polite">{{num(supportUnread)}}</span><span v-else class="message-count">—</span></a><a v-if="!demoMode" href="/contact/push" class="secondary device-action" title="تنظیم اعلان دستگاه">اعلان دستگاه</a></div></div>
<a v-if="!demoMode&&account?.role==='admin'" class="production-gateway" href="/production"><span class="production-gateway-icon" aria-hidden="true">▦</span><span><small>سامانه مستقل کارخانه</small><strong>کارخانه‌یار صبا</strong><small>برنامه تولید، ظرفیت و کارگاه‌ها</small></span><span class="production-gateway-action">ورود به تولیدیار ←</span></a>
<OwnerEnrollmentNotice v-if="!demoMode&&account?.role==='admin'"/>
<p v-if="demoMode" role="status" class="notice">محیط آزمایشی بدون ورود؛ داده‌ها نمونه و تغییرات موقت هستند. اطلاعات واقعی و ثبت عملیاتی غیرفعال است. <a href="/dashboard?mode=owner">ورود مدیر کل</a></p><p v-if="message" role="alert" class="notice">{{message}}</p>
<template v-if="tab==='overview'"><div class="overview-intro"><div><h2>وضعیت فروشگاه در یک نگاه</h2><p>سفارش‌ها، کالاها و پیام‌های جدید را از اینجا مدیریت کنید.</p></div><button @click="choose('orders')">مشاهده سفارش‌ها</button></div><div class="metrics"><button v-for="s in stats" :key="s.label" type="button" class="metric-card" @click="choose(s.target);if(s.filter)statusFilter=s.filter"><span class="metric-top"><small>{{s.label}}</small><span class="metric-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><template v-if="s.filter==='pending'"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></template><template v-else-if="s.target==='orders'"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></template><template v-else-if="s.target==='products'"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v8l9 5 9-5V8M12 13v8"/></template><template v-else><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></template></svg></span></span><strong>{{s.value}}</strong><span class="metric-hint">{{s.hint}} <span aria-hidden="true">‹</span></span></button></div><div class="dashboard-grid"><section><div class="section-head"><h2>آخرین سفارش‌ها</h2><button class="secondary" @click="choose('orders')">همه سفارش‌ها</button></div><p v-if="loading&&!report">در حال دریافت اطلاعات…</p><p v-else-if="!report">اطلاعات در دسترس نیست.</p><div v-else-if="!report.orders.length" class="empty">هنوز سفارشی ثبت نشده است.<small>سفارش‌های ثبت‌شده مشتریان از فروشگاه در این قسمت ظاهر می‌شوند.</small></div><div v-for="o in report?.orders.slice(0,5)||[]" :key="o.id" class="order-summary"><span><strong>{{o.name}}</strong><small>{{num(o.items.length)}} قلم کالا</small></span><span class="status">{{statusName(o.status)}}</span></div></section><section><h2>میانبرهای مدیریت</h2><div class="quick-grid"><a v-if="!demoMode" href="/contact/todo">پیام‌ها و درخواست‌ها</a><button class="secondary" @click="choose('features')">＋ درخواست قابلیت جدید</button><button class="secondary" @click="choose('registrations')">به‌روزرسانی ثبت کالا</button><button class="secondary" @click="choose('products')">کاتالوگ محصولات صبا</button><button class="secondary" @click="choose('orders')">بررسی سفارش‌ها</button><a :href="demoMode?undefined:'/dashboard/imed-manager'" :aria-disabled="demoMode">مدیریت آیمد میهن ↗</a><a href="/dashboard/saba-production-planner/">برنامه تولید ماهانه و گزارش ظرفیت صبا ↗</a></div></section></div></template>
<section v-if="tab==='orders'"><div class="section-head"><h2>سفارش‌های فروشگاه</h2><span class="muted">حداکثر ۱۰۰ سفارش اخیر</span></div><div class="filters"><input v-model="search" placeholder="جستجوی مشتری، شماره سفارش یا کالا" aria-label="جستجوی سفارش"><select v-model="statusFilter" aria-label="وضعیت"><option value="all">همه وضعیت‌ها</option><option value="pending">در انتظار بررسی</option><option value="approved">تأیید شده</option><option value="cancelled">لغو شده</option></select></div><p v-if="orderNotice" role="status">{{orderNotice}}</p><p v-if="!report">اطلاعات سفارش‌ها در دسترس نیست.</p><div v-else-if="!filtered.length" class="empty">سفارشی مطابق فیلتر وجود ندارد.</div><details v-for="o in filtered" :key="o.id" class="order-detail"><summary><span><strong>{{o.name}}</strong> <small>{{o.created_at}}</small></span><span class="status">{{statusName(o.status)}}</span></summary><p>{{o.email}}</p><small dir="ltr">{{o.id}}</small><div class="item-line" v-for="(i,k) in o.items" :key="k"><span>{{i.name}}</span><strong>{{num(i.quantity)}} عدد</strong></div><div v-if="o.status==='pending'" class="filters"><button :disabled="orderBusy!==null" @click="reviewOrder(o,'approved')">تأیید درخواست</button><button class="secondary" :disabled="orderBusy!==null" @click="reviewOrder(o,'cancelled')">لغو درخواست</button><small>تأیید درخواست به معنی پرداخت یا ارسال نیست.</small></div><div v-if="o.status==='approved'&&!demoMode" class="filters"><template v-if="o.quote_amount_rial!=null"><strong>مبلغ نهایی: {{num(o.quote_amount_rial)}} ریال</strong><small>پیش‌فاکتور {{o.quote_active?'معتبر است':'منقضی شده'}}</small></template><template v-else><label>مبلغ نهایی (ریال)<input v-model="quoteAmount[o.id]" type="number" min="10" max="1000000000000" step="10" inputmode="numeric"></label><label>اعتبار (روز)<input v-model="quoteDays[o.id]" type="number" min="1" max="30" step="1" placeholder="۳" inputmode="numeric"></label><button :disabled="quoteBusy!==null" @click="saveOrderQuote(o)">ثبت مبلغ نهایی</button></template></div></details></section>
<section v-if="tab==='products'"><div class="section-head"><h2>محصولات توسعه تجهیز صبا</h2><small>{{num(productList.length)}} کالا</small></div><div class="filters"><select v-model="catalogFilter" aria-label="نوع کاتالوگ"><option value="all">همه محصولات صبا</option><option value="goods">کالاهای سپیدار</option><option value="gtin">مدل‌های ثبت‌شده</option></select><input v-model="search" placeholder="جستجوی نام، مدل، رنگ یا اندازه" aria-label="جستجوی محصول"></div><p v-if="catalogNotice" role="status">{{catalogNotice}}</p><p v-if="productError">دریافت محصولات ممکن نیست.</p><div v-else class="catalog-list"><div v-for="p in productList" :key="p.id" class="item-line"><div><strong>{{p.customer?.name||p.name}}</strong><small>{{p.customer?.group||p.group}}</small><small v-for="s in (p.customer?.specs||[]).filter(s=>['مدل','رنگ','اندازه'].includes(s.label))" :key="s.label">{{s.label}}: {{s.value}}</small></div><div class="visibility-controls"><span>{{p.price_rial==null?'استعلام قیمت':num(p.price_rial)+' ریال'}}</span><small v-if="p.orderable===false">فقط مشاهده</small><button class="secondary" @click="openProduct(p)">ویرایش عکس، مشخصات و قیمت</button><label><input type="checkbox" :checked="p.visible" :disabled="catalogBusy!==null||(p.kind==='gtin'&&p.registration_status!=='approved')" @change="setVisibility(p,$event.target.checked,$event.target.checked&&p.featured);$event.target.checked=p.visible"> نمایش در سایت</label><label v-if="p.kind==='gtin'"><input type="checkbox" :checked="p.featured" :disabled="catalogBusy!==null||!p.visible||p.registration_status!=='approved'" @change="setVisibility(p,p.visible,$event.target.checked);$event.target.checked=p.featured"> صفحه اصلی</label><small v-if="p.kind==='gtin'">{{regStatus(p.registration_status)}}</small></div></div></div><div v-if="editProduct" class="profile-overlay" @click.self="!profileBusy&&(editProduct=null)"><form class="profile-form" @submit.prevent="saveProduct"><div class="section-head"><h2>ویرایش اطلاعات محصول</h2><button type="button" class="secondary" :disabled="profileBusy" @click="editProduct=null">بستن</button></div><p class="muted">این اطلاعات در فروشگاه نمایش داده می‌شوند. اطلاعات ثبت تجهیزات پزشکی و شناسه سپیدار تغییر نمی‌کنند.</p><ProductPhotoPreview :key="editProduct.id" :product="editProduct"/><div class="profile-grid"><label v-for="[key,label] in editFields" :key="key" :class="{wide:key==='description'}">{{label}}<textarea v-if="key==='description'" v-model.trim="profileDraft[key]" maxlength="1500" rows="3"></textarea><input v-else v-model.trim="profileDraft[key]" :required="key==='name'||key==='group'" maxlength="180"></label><label>قیمت (ریال)<input v-model="priceDraft" type="number" min="0" max="1000000000000" step="1" placeholder="خالی = استعلام قیمت"></label></div><p role="status">{{profileMessage}}</p><button :disabled="profileBusy">{{profileBusy?'در حال ذخیره…':'ذخیره تغییرات'}}</button></form></div></section>
<section v-if="tab==='features'" class="feature-section"><div class="section-head"><h2>درخواست قابلیت جدید</h2><a v-if="!demoMode" class="secondary" href="/contact/todo">پیگیری درخواست‌ها</a></div><p class="muted">قابلیت مورد نیاز را بنویسید تا در فهرست درخواست‌های توسعه ثبت و بررسی شود. ثبت درخواست به معنی اجرای خودکار آن نیست.</p><form class="feature-form" @submit.prevent="submitFeature"><fieldset :disabled="featureBusy"><label>بخش موردنظر<select v-model="featureForm.area" required><option v-for="area in featureAreas" :key="area">{{area}}</option></select></label><label>عنوان قابلیت<input v-model.trim="featureForm.title" minlength="3" maxlength="100" required placeholder="مثلاً گزارش موجودی ماهانه"></label><label>اولویت<select v-model="featureForm.priority"><option v-for="priority in featurePriorities" :key="priority">{{priority}}</option></select></label><label>شرح قابلیت و نتیجه مورد انتظار<textarea v-model.trim="featureForm.description" rows="6" minlength="5" maxlength="1700" required placeholder="این قابلیت چه مشکلی را حل کند و چگونه کار کند؟"></textarea></label><label class="feature-publish"><input v-model="featureForm.publish" type="checkbox"> اجازه افزودن متن غیرمحرمانه به فهرست عمومی توسعه</label><small>پیش‌فرض خصوصی است. اطلاعات مشتری، رمز عبور یا اطلاعات محرمانه را در درخواست ننویسید.</small><button :disabled="featureBusy">{{featureBusy?'در حال ثبت…':'ثبت درخواست قابلیت'}}</button></fieldset></form><p v-if="featureNotice" :role="featureError?'alert':'status'" class="notice">{{featureNotice}}</p></section>
<section v-if="tab==='registrations'"><h2>به‌روزرسانی GTIN و IRC</h2><p class="muted">فایل خروجی سامانه تجهیزات پزشکی (xlsx) را انتخاب کنید. IR Code و IRC مجزا هستند. وضعیت ثبت مطابق فایل است، نه استعلام زنده. برای محصول جدید شناسه ثبت و نام لازم است.</p><p>ستون‌ها: شناسه درخواست، نام محصول، GTIN، IRC (به صورت Text)، IR Code، وضعیت.</p><div class="filters"><input type="file" accept=".xlsx" :disabled="registrationBusy" @change="selectExcel" aria-label="فایل اکسل GTIN و IRC"><button class="secondary" @click="downloadTemplate">دریافت الگوی ستون‌ها (CSV)</button></div><p role="status">{{registrationMessage}}</p><div v-if="registrationPreview.length"><p>{{registrationPreview.length}} ردیف | {{importErrors}} دارای خطا</p><div class="registry-scroll"><table><thead><tr><th>ردیف</th><th>کالا</th><th>GTIN</th><th>IRC</th><th>وضعیت قبلی / جدید</th><th>نتیجه</th></tr></thead><tbody><tr v-for="(r,i) in registrationPreview" :key="i"><td>{{r.row}}</td><td>{{r.name}}</td><td dir="ltr">{{r.gtin||'—'}}</td><td dir="ltr">{{r.irc_code||'—'}}</td><td>{{regStatus(r.previous_status)}} / {{regStatus(r.status)}}</td><td>{{r.errors.length?r.errors.join('؛ '):r.new_record?'جدید؛ عدم انتشار خودکار':'به‌روزرسانی'}}</td></tr></tbody></table></div><label class="confirm-import"><input v-model="registrationConfirmed" type="checkbox" :disabled="!!importErrors||registrationBusy"> فایل و تغییرات را بررسی و تأیید کردم.</label><button :disabled="!registrationConfirmed||!!importErrors||registrationBusy" @click="applyRegistration">اعمال تغییرات</button></div><h3>فهرست ثبت‌ها</h3><input v-model="search" placeholder="نام، GTIN یا IRC" aria-label="جستجوی ثبت"><div class="registry-scroll"><table><thead><tr><th>نام محصول</th><th>GTIN</th><th>IRC</th><th>IR Code</th><th>وضعیت ثبت</th><th>نمایش</th></tr></thead><tbody><tr v-for="p in registrationList" :key="p.id"><td>{{p.name}}</td><td dir="ltr">{{p.gtin||'—'}}</td><td dir="ltr">{{p.irc_code||'نامشخص'}}</td><td dir="ltr">{{p.ir_code||'—'}}</td><td>{{regStatus(p.registration_status)}}</td><td><label><input type="checkbox" :checked="p.visible" :disabled="catalogBusy!==null||p.registration_status!=='approved'" @change="setVisibility(p,$event.target.checked,$event.target.checked&&p.featured);$event.target.checked=p.visible"> سایت</label></td></tr></tbody></table></div><p role="status">{{catalogNotice}}</p></section>
<OwnerUserDirectory v-if="tab==='staff'&&!demoMode&&account?.role==='admin'" :initial-pending="dashboardRoute.query.pending==='1'"/>
<section v-if="tab==='customers'&&!demoMode&&account?.role==='admin'"><div class="section-head"><h2>مدیریت مشتریان</h2><button class="secondary" @click="choose('staff')">مشاهده همه کاربران و تعیین نقش</button></div><p>همه حساب‌های ثبت‌شده، اطلاعات مشتریان و نقش کارکنان در یک فهرست مدیریت کاربران نمایش داده می‌شوند.</p></section>
<section v-if="tab==='customers'&&demoMode"><h2>حساب‌های آزمایشی</h2><p>فهرست واقعی فقط پس از ورود مدیر نمایش داده می‌شود.</p></section>
</div>
<nav class="admin-bottom-nav" :inert="mobileNav" aria-label="ناوبری اصلی موبایل">
<button type="button" :class="{active:tab==='overview'&&!mobileNav}" :aria-current="tab==='overview'&&!mobileNav?'page':undefined" @click="choose('overview')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6"/></svg><span>خانه</span></button>
<button type="button" :class="{active:tab==='orders'&&!mobileNav}" :aria-current="tab==='orders'&&!mobileNav?'page':undefined" @click="choose('orders')"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg><span>سفارش‌ها</span></button>
<button type="button" :class="{active:tab==='products'&&!mobileNav}" :aria-current="tab==='products'&&!mobileNav?'page':undefined" @click="choose('products')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v8l9 5 9-5V8M12 13v8"/></svg><span>محصولات</span></button>
<a v-if="!demoMode" href="/contact/todo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span>پیام‌ها</span><span v-if="supportUnread>0" class="bottom-count">{{num(supportUnread)}}</span></a>
<button v-else type="button" :class="{active:tab==='customers'&&!mobileNav}" @click="choose('customers')"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>مشتریان</span></button>
<button type="button" :class="{active:mobileNav||['registrations','customers','staff'].includes(tab)&&!demoMode}" :aria-expanded="mobileNav" aria-controls="admin-navigation" @click="toggleMenu"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg><span>بیشتر</span></button>
</nav></div>
</template>
<style scoped>
@media(max-width:640px){.manager-login-card input,.admin-shell input,.admin-shell select,.admin-shell textarea{font-size:16px}.manager-login-card input,.manager-login-card button,.admin-shell .side-link{min-height:44px}.manager-login-card,.admin-shell main{min-width:0;overflow-wrap:anywhere}.admin-sidebar{overscroll-behavior:contain}}

.feature-form{max-width:680px}.feature-form fieldset{border:0;padding:0;margin:0;min-width:0;display:grid;gap:12px}.feature-form label{display:grid;gap:6px;font-weight:600}.feature-form input:not([type=checkbox]),.feature-form select,.feature-form textarea{width:100%;box-sizing:border-box;font:inherit;border:1px solid #bdcdd2;border-radius:10px;padding:12px;min-height:44px;background:white;color:#17364a}.feature-form textarea{resize:vertical}.feature-form .feature-publish{display:flex;align-items:flex-start;gap:8px;font-size:14px}.feature-form .feature-publish input{width:auto}.feature-form small{color:#526979}.feature-form button{min-height:44px}.feature-section .section-head{flex-wrap:wrap}

.admin-shell{min-height:100vh;display:grid;grid-template-columns:244px minmax(0,1fr);background:#f4f7fa}.admin-sidebar{display:flex;flex-direction:column;gap:7px;background:#102e42;color:#fff;padding:24px 16px;position:sticky;top:0;height:100vh;overflow:auto}.admin-logo{font-size:27px;font-weight:800;color:#fff;line-height:1.5;padding:0 10px 24px}.admin-logo small{display:block;color:#a6c5d0;font-size:12px;font-weight:400}.nav-label{font-size:12px;color:#8fb4c5;margin:16px 10px 5px}.side-link{display:flex;gap:10px;align-items:center;text-align:right;background:transparent;color:#dcebf1;font-size:14px;padding:13px;border-radius:10px;text-decoration:none}.side-link span{font-size:18px}.side-link.active,.side-link:hover{background:#087d79;color:white}.side-bottom{margin-top:auto;display:grid;gap:5px}.admin-main{padding:clamp(16px,3vw,40px);min-width:0}.admin-top,.section-head,.order-summary,.item-line,summary{display:flex;justify-content:space-between;align-items:center;gap:12px}.admin-top h1{margin:5px 0;font-size:28px}.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:20px 0}.metrics article{padding:18px;margin:0;box-shadow:none;border-radius:14px}.metrics strong{display:block;font-size:32px;color:#087d79}.metrics span,.order-summary small,.item-line small,.empty small{display:block;font-size:12px;color:#526a76}.dashboard-grid{display:grid;grid-template-columns:1.6fr 1fr;gap:16px}.admin-main section{margin:12px 0;border-radius:16px;padding:20px}.section-head h2{margin:0}.empty{padding:36px 10px;text-align:center;color:#526a76}.order-summary,.item-line{border-bottom:1px solid #e5ecee;padding:12px 0}.status{background:#e8f3f2;color:#086660;padding:4px 10px;border-radius:8px;font-size:12px;white-space:nowrap}.quick-grid{display:grid;gap:12px}.quick-grid a{padding:12px;background:#eef5f6;border-radius:10px}.filters{display:flex;gap:10px;margin:18px 0;flex-wrap:wrap}.filters input{flex:1;min-width:160px}select{font:inherit;border:1px solid #c5d7db;border-radius:10px;padding:10px;background:white}.order-detail{border:1px solid #dce7e9;padding:14px;border-radius:12px;margin:12px 0;overflow-wrap:anywhere}summary{cursor:pointer;flex-wrap:wrap}.notice{background:#fff5e0;padding:12px;border-radius:10px}.catalog-list{margin-top:12px}@media(max-width:900px){.admin-shell{grid-template-columns:180px minmax(0,1fr)}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-grid{grid-template-columns:1fr}}@media(max-width:620px){.admin-shell{display:block}.admin-sidebar{height:auto;position:relative;display:flex;flex-direction:row;flex-wrap:wrap;padding:12px;gap:5px}.admin-logo{width:100%;font-size:22px;padding:0 5px 4px}.nav-label{display:none}.side-link{font-size:12px;padding:8px 10px}.side-link span{display:none}.side-bottom{margin:0;display:flex;gap:4px}.admin-main{padding:12px}.admin-top h1{font-size:22px}.metrics article{padding:12px}.metrics strong{font-size:26px}.admin-main section{padding:14px}.section-head{flex-wrap:wrap}}
.visibility-controls{display:flex;flex-direction:column;gap:6px;align-items:flex-start;font-size:13px}.visibility-controls label,.confirm-import{display:flex;gap:8px;align-items:center}.visibility-controls input,.confirm-import input,.registry-scroll input{width:auto}.confirm-import{margin:14px 0}.registry-scroll{overflow:auto;margin:15px 0}.registry-scroll table{border-collapse:collapse;min-width:720px;width:100%;font-size:13px}.registry-scroll td,.registry-scroll th{border-bottom:1px solid #dce7e9;padding:10px;text-align:right}.registry-scroll th{background:#edf5f5}.registry-scroll td{overflow-wrap:anywhere}.profile-overlay{position:fixed;inset:0;background:#102e4288;z-index:1000;display:grid;place-items:center;padding:12px}.profile-form{background:#fff;color:#183044;border-radius:16px;padding:20px;max-width:680px;width:100%;max-height:90vh;overflow:auto;box-shadow:0 12px 40px #102e4244}.profile-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.profile-grid label{display:grid;gap:6px;min-width:0;font-size:13px;font-weight:600}.profile-grid input,.profile-grid textarea{width:100%;box-sizing:border-box;font:inherit;border:1px solid #c8d6dd;border-radius:8px;padding:10px;min-width:0}.profile-grid .wide{grid-column:1/-1}@media(max-width:540px){.profile-grid{grid-template-columns:1fr}.profile-form{padding:14px}}.manager-login{min-height:100vh;display:grid;place-items:center;padding:20px;background:#edf5f5;color:#183044}.manager-login-card{width:100%;max-width:440px;background:#fff;padding:26px;border-radius:20px;box-shadow:0 12px 40px #102e421c;box-sizing:border-box}.manager-login-back{display:block;color:#12645f;margin-bottom:20px;font-size:13px}.manager-login-card h1{font-size:25px;margin:12px 0}.manager-login-card form{display:grid;gap:12px;margin:18px 0}.manager-login-card label{display:grid;gap:5px;font-weight:600}.manager-login-card input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #c8d6dd;border-radius:9px;font:inherit}.manager-login-card .show-admin-password{display:flex;align-items:center;font-size:13px}.show-admin-password input{width:auto}.manager-login-card button{min-height:45px}
/* Dashboard presentation only; existing operational actions are unchanged. */
.admin-shell{--panel-accent:#087b75;--panel-ink:#193548;--panel-line:#dfe8e8;direction:rtl;grid-template-columns:224px minmax(0,1fr);background:#f5f8f8;color:var(--panel-ink);min-height:100dvh}
.admin-sidebar{background:#fff;color:var(--panel-ink);border-inline-end:1px solid var(--panel-line);padding:20px 12px;gap:12px;box-sizing:border-box;height:100dvh}
.brand-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:2px 6px 12px}
.admin-logo{display:flex;align-items:center;gap:10px;font-size:23px;color:var(--panel-ink);padding:0;text-decoration:none;line-height:1.45}
.admin-logo img{flex:none;object-fit:contain;border-radius:10px}
.admin-logo small{color:#607982;font-size:12px}
.admin-navigation{display:flex;flex-direction:column;gap:5px;flex:1}
.nav-label{color:#607982;margin:10px 12px 4px;display:block;font-weight:600}
.side-link{color:#37515d;padding:11px 12px;border:0;border-radius:9px;font-weight:500;min-height:42px;width:100%;box-sizing:border-box;box-shadow:none}
.side-link.active{background:#e2f2ef;color:#076761;font-weight:700}
.side-link:hover{background:#edf5f4;color:#076761}
.side-link span{width:20px;text-align:center;flex:none;color:inherit}
.nav-group{border-top:1px solid var(--panel-line);margin-top:12px;padding-top:10px}
.nav-group summary{font-size:13px;font-weight:600;color:#526b76;padding:10px;list-style:none}
.nav-group summary::-webkit-details-marker{display:none}
.nav-group[open] summary span{transform:rotate(180deg)}
.nav-group .side-link{font-size:13px;padding:9px 10px}
.side-bottom{padding-top:12px;border-top:1px solid var(--panel-line)}
.logout-link{color:#9e3b41}
.mobile-menu{display:none}
.admin-main{width:100%;max-width:1440px;margin:0 auto;padding:clamp(16px,3vw,34px);box-sizing:border-box}
.admin-top{align-items:center;margin-bottom:24px;padding-bottom:18px;border-bottom:1px solid var(--panel-line)}
.page-heading{min-width:0}
.page-heading small{color:#607982;font-size:12px}
.admin-top h1{font-size:26px;margin:3px 0 0;line-height:1.5}
.top-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px}
.top-actions .secondary{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:8px 12px;font-size:13px;white-space:nowrap;box-shadow:none}
.message-count{font-size:12px;font-weight:700;color:#076761;background:#dff1ed;border-radius:20px;min-width:22px;padding:2px 6px;text-align:center}
.overview-intro{display:flex;align-items:center;justify-content:space-between;gap:14px;background:#e8f4f1;border:1px solid #d5e9e3;border-radius:16px;padding:20px 24px}
.overview-intro h2{margin:0 0 6px;font-size:19px}
.overview-intro p{margin:0;color:#526b76;font-size:13px;line-height:1.9}
.overview-intro button{white-space:nowrap;min-height:42px}
.metrics{gap:12px;margin:18px 0}
.metrics article,.admin-main section{background:white;border:1px solid var(--panel-line);box-shadow:none;border-radius:14px}
.metrics article{padding:18px;min-width:0}
.metrics article small{color:#526b76;font-weight:600}
.metrics strong{font-size:30px;color:var(--panel-ink);line-height:1.7}
.metrics span{line-height:1.7}
.dashboard-grid{gap:14px;align-items:start}
.admin-main section{padding:20px;margin:0 0 14px}
.admin-main section h2{font-size:17px}
.quick-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.quick-grid a,.quick-grid button{display:flex;align-items:center;justify-content:center;min-height:48px;text-align:center;background:#f3f8f7;border:1px solid var(--panel-line);color:#205d5b;border-radius:10px;font-size:13px;padding:10px;text-decoration:none;box-sizing:border-box}
.empty{background:#f8faf9;border-radius:10px;margin-top:12px}
.filters input,.filters select{min-height:42px;box-sizing:border-box}
.item-line{gap:16px}.item-line>div:first-child{min-width:0;overflow-wrap:anywhere}
.admin-shell button:focus-visible,.admin-shell a:focus-visible,.admin-shell summary:focus-visible{outline:2px solid #087b75;outline-offset:3px}
@media(max-width:900px){.admin-shell{grid-template-columns:190px minmax(0,1fr)}.admin-top{flex-wrap:wrap}.top-actions{justify-content:flex-start}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.admin-shell{display:block}.admin-sidebar{position:relative;height:auto;padding:12px 14px;display:block;border-inline-end:0;border-bottom:1px solid var(--panel-line);overflow:visible}.brand-row{padding:0}.admin-logo{width:auto;font-size:20px}.admin-logo img{width:36px;height:36px}.mobile-menu{display:inline-flex;align-items:center;gap:7px;padding:8px 12px;min-height:38px;border:1px solid var(--panel-line);background:#f5f9f8;color:var(--panel-ink);border-radius:8px}.admin-navigation{display:none;margin-top:12px}.admin-navigation.expanded{display:flex}.side-link{font-size:14px}.side-link span{display:inline-block}.side-bottom{display:grid}.admin-main{padding:15px 12px}.admin-top{gap:12px;margin-bottom:16px;padding-bottom:12px}.admin-top h1{font-size:23px}.top-actions{width:100%;justify-content:flex-start;gap:6px}.top-actions .secondary{font-size:12px;padding:7px 9px}.overview-intro{padding:14px;align-items:flex-start;flex-direction:column;gap:10px}.overview-intro h2{font-size:17px}.overview-intro button{width:100%}.metrics{gap:8px;margin:12px 0}.metrics article{padding:12px}.metrics strong{font-size:25px}.admin-main section{padding:14px}.item-line{align-items:flex-start;flex-wrap:wrap}.visibility-controls{width:100%}.quick-grid{gap:8px}}
@media(prefers-reduced-motion:reduce){.admin-shell *{scroll-behavior:auto!important}}


.admin-shell{--panel-line:#dce7e7;background:#f5f8f8}
.admin-main{max-width:1500px}
.admin-top{background:#fff;border:1px solid var(--panel-line);border-radius:15px;padding:16px 18px;margin-bottom:16px}
.overview-intro{background:#f0f7f5;border-color:#dbeae5}
.metric-card{font:inherit;text-align:right;display:flex;flex-direction:column;align-items:stretch;gap:6px;min-width:0;background:#fff;color:var(--panel-ink);padding:17px;border:1px solid var(--panel-line);border-radius:13px;box-shadow:none;cursor:pointer}
.metric-card:hover{border-color:#9fcfc5;background:#f9fcfb}
.metric-top{display:flex;justify-content:space-between;align-items:center;gap:6px}
.metric-top small{font-weight:600;color:#526b76}
.metric-icon{display:inline-grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:#e8f4f1;color:#087b75;font-size:19px}
.metric-card strong{font-size:30px;line-height:1.55}
.metric-card .metric-hint{display:flex;justify-content:space-between;gap:6px;font-size:12px;color:#526b76;line-height:1.65}
.metric-hint>span{font-size:18px;color:#087b75}
.quick-grid a,.quick-grid button{justify-content:flex-start;text-align:right;padding:12px;min-height:54px}
.quick-grid a:hover,.quick-grid button:hover{background:#e8f4f1;border-color:#afd8ce}
.admin-main section .section-head{padding-bottom:10px;border-bottom:1px solid #e8eeee}
.manager-login-card{border:1px solid #dce7e7;box-shadow:0 12px 35px #1935480d}
.manager-login-card h1{line-height:1.6}
@media(max-width:620px){.admin-top{padding:12px;margin-bottom:12px}.metric-card{padding:10px;gap:5px}.metric-card strong{font-size:24px}.metric-icon{width:28px;height:28px;font-size:16px}.metric-top small,.metric-card .metric-hint{font-size:11px}.quick-grid a,.quick-grid button{padding:9px;font-size:12px}}

/* Larger dashboard icons with comfortable touch targets. */
.admin-shell .side-link{min-height:48px;gap:12px}
.admin-shell .side-link>span{display:inline-grid;place-items:center;flex:0 0 30px;width:30px;font-size:25px;line-height:1.2}
.admin-shell .admin-logo img{width:50px;height:50px}
.metrics .metric-icon{display:inline-grid;place-items:center;width:52px;height:52px;flex:0 0 52px;font-size:30px;color:#087b75;border-radius:13px}
.metrics .metric-icon svg{display:block;width:30px;height:30px}
.top-actions .inbox-action svg{width:25px;height:25px;flex:none}
.top-actions .secondary{min-height:46px}
.mobile-menu span{font-size:24px;line-height:1}
@media(max-width:620px){.admin-shell .admin-logo img{width:44px;height:44px}.metrics .metric-icon{width:44px;height:44px;flex-basis:44px;border-radius:11px}.metrics .metric-icon svg{width:27px;height:27px}.metric-top{gap:4px}.metric-top small{line-height:1.6}.mobile-menu{min-height:44px}.top-actions .inbox-action svg{width:24px;height:24px}}

.admin-bottom-nav,.mobile-nav-backdrop{display:none}
@media(max-width:700px){
.admin-shell{display:block;padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}
.admin-sidebar{position:relative;height:auto;display:block;padding:12px 14px;overflow:visible;border-inline-end:0;border-bottom:1px solid var(--panel-line)}
.brand-row{padding:0}.admin-logo{width:auto}.mobile-menu{display:none}
.admin-navigation{display:none;margin:0}
.admin-navigation.expanded{display:flex;position:fixed;right:10px;left:10px;bottom:calc(84px + env(safe-area-inset-bottom,0px));max-height:calc(100dvh - 110px - env(safe-area-inset-bottom,0px));overflow:auto;overscroll-behavior:contain;background:white;padding:14px;border:1px solid var(--panel-line);border-radius:18px;box-shadow:0 -8px 32px #19354822;z-index:91}
.mobile-nav-backdrop{display:block;position:fixed;inset:0;border:0;border-radius:0;background:#19354855;z-index:90;width:100%;height:100%;padding:0}
.admin-bottom-nav{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:92;background:#fff;border-top:1px solid #dce5eb;padding:7px 5px calc(7px + env(safe-area-inset-bottom,0px));gap:3px;box-shadow:0 -4px 20px #123d4c12}
.admin-bottom-nav>button,.admin-bottom-nav>a{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;flex:1;min-width:0;min-height:60px;background:white;color:#42616b;border:0;border-radius:12px;font:inherit;font-size:11px;font-weight:600;line-height:1.5;padding:6px 2px;text-decoration:none;box-shadow:none}
.admin-bottom-nav svg{width:26px;height:26px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.admin-bottom-nav>.active{background:#e2f3f1;color:#087e83}
.admin-bottom-nav .bottom-count{position:absolute;top:3px;right:calc(50% - 23px);background:#087e83;color:white;border:2px solid white;padding:0 4px;min-width:18px;height:18px;font-size:10px;border-radius:20px;line-height:14px}
.side-link span{display:inline-grid}
}
@media print{.admin-bottom-nav,.mobile-nav-backdrop{display:none!important}.admin-shell{padding-bottom:0}}

/* Right rail · same destinations on desktop and compact mobile drawer. */
.admin-shell{grid-template-columns:clamp(210px,19vw,268px) minmax(0,1fr)}
.admin-sidebar{padding-inline:13px;scrollbar-width:thin;scrollbar-gutter:stable;overscroll-behavior:contain}
.admin-navigation{gap:12px}
.sidebar-group{display:grid;align-content:start;gap:3px}
.sidebar-group+.sidebar-group,.nav-group{border-top:1px solid var(--panel-line);padding-block-start:9px;margin:0}
.admin-navigation .nav-label{display:block;color:#435d69;font-size:12px;margin:0 10px 3px;padding:2px 0}
.admin-navigation .side-link{justify-content:flex-start;gap:9px;min-height:42px;padding:8px 9px;border:1px solid transparent;text-align:start}
.admin-navigation .side-link .side-icon{display:inline-grid;place-items:center;inline-size:26px;block-size:26px;border-radius:8px;background:#edf4f4;color:#315d61;font-size:16px;flex-shrink:0}
.admin-navigation .side-link .side-text{display:block;text-align:start;inline-size:auto;min-width:0;font:inherit;white-space:normal;overflow-wrap:anywhere;flex:1}
.admin-navigation .side-link.active{border-color:#b9ded5}
.side-count{background:#e8f5f2;color:#176959;font-size:11px;min-width:1.55rem;padding:2px 4px;box-sizing:border-box;text-align:center;border-radius:20px;line-height:1.4;margin-inline-start:auto}
.admin-navigation :where(a,button,summary):focus-visible,.mobile-menu:focus-visible,.admin-bottom-nav :where(a,button):focus-visible{outline:2px solid #087b75;outline-offset:1px}
.drawer-header{display:none}
@media(max-width:700px){
 .admin-sidebar{scrollbar-gutter:auto}
 .mobile-menu{display:inline-flex!important;align-items:center;gap:6px;min-height:44px;background:white;color:#193548;border:1px solid #cbd9dc;padding:6px 12px;border-radius:10px}
 .mobile-menu span{font-size:19px}
 .admin-navigation.expanded{position:fixed;inset:0 0 0 auto;inline-size:min(88vw,340px);max-height:100dvh;border-radius:16px 0 0 16px;z-index:94;padding:12px 12px calc(14px + env(safe-area-inset-bottom,0px));box-shadow:-12px 0 34px #19354833;overscroll-behavior:contain}
 .mobile-nav-backdrop{z-index:93}
 .drawer-header{position:sticky;top:-12px;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:48px;padding:7px 2px;background:#fff;border-bottom:1px solid var(--panel-line)}
 .drawer-header button{min-height:44px;border:1px solid #cbd9dc;background:white;color:#234957;border-radius:8px;padding:5px 10px}
 .admin-navigation .side-link{min-height:44px}
}
.saba-dash-nav{margin:14px 0;padding:14px;border:1px solid #dce8e7;border-radius:12px;background:white}.saba-dash-nav h3{margin:0 0 8px;font-size:15px}.saba-dash-nav summary{font-weight:700;color:#255a59;padding:8px}.saba-dash-links{display:flex;flex-wrap:wrap;gap:8px}.saba-dash-links a{display:inline-flex;align-items:center;min-height:44px;background:#edf6f3;color:#075c58;border-radius:9px;padding:8px 11px;text-decoration:none;font-size:13px}.production-gateway{display:flex;align-items:center;gap:15px;min-width:0;padding:16px 20px;margin:12px 0 20px;border-radius:16px;background:linear-gradient(120deg,#063d56,#076c68);color:#fff;text-decoration:none;box-shadow:0 6px 18px #123c4e24;border:1px solid #0e817a}.production-gateway>span:nth-child(2){display:grid;gap:4px;flex:1;min-width:0}.production-gateway strong{font-size:clamp(18px,3vw,24px);line-height:1.5}.production-gateway small{color:#d5eeeb;font-size:12px}.production-gateway-icon{display:grid;place-items:center;flex:0 0 46px;height:46px;background:#ffffff20;border-radius:12px;font-size:30px}.production-gateway-action{padding:8px 12px;border:1px solid #b5d8d1;border-radius:10px;font-size:13px;font-weight:700;white-space:nowrap}.production-gateway:focus-visible{outline:3px solid #44bdb2;outline-offset:3px}.production-gateway:hover{filter:brightness(1.08)}@media(max-width:540px){.production-gateway{flex-wrap:wrap;padding:13px;gap:9px}.production-gateway-action{width:100%;text-align:center}.production-gateway-icon{flex-basis:40px;height:40px}}
.manager-customer-login{display:block;width:100%;box-sizing:border-box;text-align:center;padding:12px;border-radius:10px;background:#087d79;color:#fff;text-decoration:none;font-weight:700;margin:12px 0}.owner-password-heading{font-size:15px;margin-top:18px;color:#365865}
</style>

