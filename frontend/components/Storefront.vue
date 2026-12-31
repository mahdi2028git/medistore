<script setup>
import {workshopLoginReturn} from '../shared/saba-workshop-login.mjs'
import {clearOperatorDrafts} from '../shared/saba-operator-draft.mjs'
import SmsCustomerEntry from './SmsCustomerEntry.vue'
import EmailOtpEntry from './EmailOtpEntry.vue'
import CustomerProfile from './CustomerProfile.vue'
import CustomerAccountDetails from './CustomerAccountDetails.vue'
import CustomerOrderReadiness from './CustomerOrderReadiness.vue'
const visibleOrderDetails=ref({})
function toggleOrderDetails(id,event){visibleOrderDetails.value={...visibleOrderDetails.value,[id]:event.currentTarget.open}}
import { classifyCustomerIdentifier } from '../utils/customer-identifier.mjs'
import {safeCustomerHome,customerAuthNext,postCustomerAuth} from '../shared/customer-landing.mjs'
import {verifiedOwnerPassword} from '../shared/verified-owner-password.mjs'
import {safeProductionReturn} from '../shared/saba-production-login.mjs'
const props=defineProps({view:{type:String,default:'home'},panelMode:Boolean})
const view=props.view
const panelMode=props.panelMode
function retryProducts(){window.location.reload()}
const smsResetReady=ref(false),smsEntry=ref(null)
const emailAccessEnabled=ref(false), emailAccessPublic=ref(false), emailOtpEnabled=ref(false), emailOtpChecked=ref(false)
if(view==='login'||view==='account')onMounted(async()=>{try{const status=await $fetch('/api/customer-email/status');emailAccessEnabled.value=status?.enabled===true;emailAccessPublic.value=emailAccessEnabled.value&&status?.publicEnabled===true;emailOtpEnabled.value=status?.authEnabled===true}catch{}finally{emailOtpChecked.value=true}})
const route=useRoute()
const googleEnabled=ref(false)
const googleLinkEmail=ref('')
if(view==='login')onMounted(async()=>{try{
 const status=await $fetch('/api/customer-google/status',{cache:'no-store'})
 googleEnabled.value=status?.enabled===true
 if(route.query.google==='link_required'&&status?.prefill?.reason==='link_required'&&classifyCustomerIdentifier(status.prefill.email)?.kind==='email'&&!identifierKind.value){
  googleLinkEmail.value=status.prefill.email;identifier.value=status.prefill.email;chooseIdentifier()
 }
}catch{}})
const workshopLogin=computed(()=>view==='login'?workshopLoginReturn(route.query):null)
const authNext=computed(()=>customerAuthNext(route.query.next,panelMode))
const googleNext=authNext
const googleNotice=computed(()=>{
 const reason=route.query.google
 const messages={
  link_required:'این ایمیل قبلاً حساب دارد. ابتدا با رمز قبلی وارد شوید، ایمیل را در حساب کاربری تأیید کنید و سپس با گوگل ادامه دهید.',
  verify_google_email:'ابتدا ایمیل حساب گوگل خود را تأیید کنید و دوباره «ادامه با گوگل» را بزنید.',
  email_method:'برای این نشانی، با ایمیل و کد تأیید مدیتوس ادامه دهید.',
  denied:'ورود از طرف گوگل کامل نشد. حساب گوگل را دوباره انتخاب کنید یا با کد تأیید ایمیل وارد شوید.',
  expired:'مهلت ورود با گوگل تمام شد. دوباره «ادامه با گوگل» را بزنید.',
  unavailable:'ورود با گوگل موقتاً در دسترس نیست. با کد ایمیل یا شماره تلفن ادامه دهید.',
  failed:'ارتباط ورود با گوگل کامل نشد. دوباره تلاش کنید یا با کد ایمیل ادامه دهید.'
 }
 return typeof reason==='string'&&Object.hasOwn(messages,reason)?messages[reason]:''
})
const roleProfile=ref(null)
const assignedHome=computed(()=>customerApp.value?'/account':safeCustomerHome(roleProfile.value))
const authChecked=ref(false)
const emallsBadge=ref(null)
const emallsBadgeLoaded=ref(false),emallsFailed=ref(false),trustFailed=ref(false)
function syncEmallsBadge(){const badge=emallsBadge.value;emallsBadgeLoaded.value=Boolean(badge?.complete&&badge.naturalWidth>0)}
onMounted(syncEmallsBadge)

import {specs,filterLabels,filterOptions,validCartItem,cartSummary,displayRetailToman} from '../utils/storefront-catalog.js'
import {outerPackSize,outerPackUnit,maxEntryQuantity,clampEntryQuantity,requestedBaseUnits,estimateOrderRials} from '../shared/storefront-order-units.mjs'
import ProductDiagram from './ProductDiagram.vue'
import CatalogLabelVisual from './CatalogLabelVisual.vue'
import AdditionalProductionCatalog from './AdditionalProductionCatalog.vue'
import {headerProductSuggestions,storefrontSearchResults,rerankStorefrontMatches} from '../utils/storefront-header-search.mjs'
import {isOriginalMeditoos} from '../shared/saba-additional-public-catalog.mjs'
import {publicAdditionalProductBySlug as additionalProductBySlug,publicAdditionalProductGroups as additionalProductGroups} from '../shared/saba-finished-public-catalog.mjs'
import {approvedProductPhoto,displayPhotoCandidates,storefrontProductRecord,safeProductJsonLd} from '../utils/storefront-product-media.mjs'
const diagramId=ref(null),diagramVisible=ref(false)
const failedHomePhotos=ref([])
const hasHomePhoto=p=>displayPhotoCandidates(p).length>0&&!failedHomePhotos.value.includes(p.id)
const homePhotoProducts=computed(()=>(products.value||[]).filter(hasHomePhoto))
function homePhotoFailed(id){if(!failedHomePhotos.value.includes(id))failedHomePhotos.value=[...failedHomePhotos.value,id]}
const visualGroups=[{id:2078834,label:'ست‌های بیمار',sub:'گان، کلاه و شلوار'},{id:2079195,label:'پوشاک جراحی',sub:'گان جراح'},{id:2079100,label:'شان‌های جراحی',sub:'انواع ساده و پرفوره'},{id:2078915,label:'ملحفه و منسوجات',sub:'ملحفه و روبالشتی'}]
const visualCollections=computed(()=>visualGroups.map(g=>({...g,product:(products.value||[]).find(p=>p.id===g.id)})).filter(g=>g.product&&hasHomePhoto(g.product)))
const heroIndex=ref(0)
const heroSlides=computed(()=>visualCollections.value)
const heroCurrent=computed(()=>heroSlides.value[heroIndex.value%Math.max(1,heroSlides.value.length)])
const heroProduct=computed(()=>heroCurrent.value?.product||homePhotoProducts.value[0])
const heroCopy=[{title:'پوشاک پزشکی، برای مراقبت حرفه‌ای',description:'ست‌های بیمار برای انتخاب آسان‌تر اجزای پوشاک مراکز درمانی.'},{title:'پوشاک تخصصی جراحی',description:'مدل‌ها و مشخصات ثبت‌شده پوشاک جراحی صبا را بررسی کنید.'},{title:'شان‌های جراحی صبا',description:'اندازه‌ها و مدل‌های موجود در کاتالوگ را مقایسه کنید.'},{title:'منسوجات بیمارستانی',description:'ملحفه، روبالشتی و ست‌های مرتبط برای درخواست خرید سازمانی.'}]
const heroText=computed(()=>heroCopy[visualGroups.findIndex(g=>g.id===heroCurrent.value?.id)]||{title:'پوشاک پزشکی، برای مراقبت حرفه‌ای',description:'مدل‌ها و مشخصات پوشاک پزشکی صبا را در کاتالوگ بررسی کنید.'})
function moveHero(delta){const n=heroSlides.value.length;if(n)heroIndex.value=(heroIndex.value+delta+n)%n}
const featuredProducts=computed(()=>[2078834,2078897,2079195,2079100,2078915,2078084].map(id=>homePhotoProducts.value.find(p=>p.id===id)).filter(Boolean))
const recentIds=ref([])
function clearRecent(){recentIds.value=[];try{localStorage.removeItem('meditoos-recent')}catch{}}
const recentProducts=computed(()=>recentIds.value.map(id=>homePhotoProducts.value.find(p=>p.id===id)).filter(Boolean).slice(0,6))
function rememberProduct(id){if(!Number.isSafeInteger(id))return;recentIds.value=[id,...recentIds.value.filter(x=>x!==id)].slice(0,12);try{localStorage.setItem('meditoos-recent',JSON.stringify(recentIds.value))}catch{}}
onMounted(()=>{try{const a=JSON.parse(localStorage.getItem('meditoos-recent')||'[]');if(Array.isArray(a))recentIds.value=a.filter(Number.isSafeInteger).slice(0,12)}catch{}if(view==='product'&&detailProduct.value)rememberProduct(detailProduct.value.id)})
const searchOpen=ref(false),searchForm=ref(null),searchActive=ref(-1),suggestionQuery=ref('')
const searchSettled=computed(()=>headerQuery.value===suggestionQuery.value)
const suggestions=computed(()=>searchSettled.value&&headerQuery.value.trim()?(view==='home'?matched.value.slice(0,8):headerProductSuggestions(products.value||[],suggestionQuery.value)):[])
const suggestionExpanded=computed(()=>searchOpen.value&&!!headerQuery.value.trim())
let suggestionTimer
function closeSearch(){searchOpen.value=false;searchActive.value=-1}
function outsideSearch(event){if(searchForm.value&&!searchForm.value.contains(event.target))closeSearch()}
function searchKeys(event){
 if(event.key==='Escape'){event.preventDefault();closeSearch();return}
 if(!['ArrowDown','ArrowUp','Enter'].includes(event.key))return
 if(event.key==='Enter'){if(suggestionExpanded.value&&searchActive.value>=0&&suggestions.value[searchActive.value]){event.preventDefault();window.location.assign(suggestions.value[searchActive.value].href)}return}
 if(!headerQuery.value.trim())return
 event.preventDefault();searchOpen.value=true
 const count=suggestions.value.length;if(!count)return
 if(searchActive.value<0)searchActive.value=event.key==='ArrowDown'?0:count-1
 else searchActive.value=(searchActive.value+(event.key==='ArrowDown'?1:-1)+count)%count
 nextTick(()=>document.getElementById('search-option-'+suggestions.value[searchActive.value]?.key)?.scrollIntoView({block:'nearest'}))
}
onMounted(()=>document.addEventListener('pointerdown',outsideSearch))
onBeforeUnmount(()=>{clearTimeout(suggestionTimer);document.removeEventListener('pointerdown',outsideSearch)})
const feedback=ref(''),feedbackTimer=ref(null)
function notifyCart(p){feedback.value=p.name+' به سبد اضافه شد';clearTimeout(feedbackTimer.value);feedbackTimer.value=setTimeout(()=>{feedback.value=''},4500)}

function openVisual(p){diagramId.value=p.id;go('product-viewer')}
const diagramProduct=computed(()=> (products.value||[]).find(p=>p.id===diagramId.value)||(products.value||[])[0])
// Account screens need no catalog to display the form or orders. Fetch it only for active search.
const deferCatalog=['login','account','orders','customer-profile','additional-catalog'].includes(view)
const { data: products, error, status:catalogStatus, execute:fetchCatalog } = await useFetch('/api/products', { key:deferCatalog?'storefront-search-catalog':'storefront-catalog', default: () => [], server:!deferCatalog, lazy:deferCatalog, immediate:!deferCatalog })
const catalogPending=computed(()=>catalogStatus.value==='pending')
function loadSearchCatalog(){if(deferCatalog&&headerQuery.value.trim()&&!products.value?.length&&!catalogPending.value)void fetchCatalog()}
const cart = ref([])
const customerApp=ref(false)
onMounted(()=>{customerApp.value=navigator.userAgent.includes('MeditoosCustomer/')})

const restored=ref(false), online=ref(true), localWarning=ref('')
onMounted(()=>{online.value=navigator.onLine;window.addEventListener('online',()=>{online.value=true});window.addEventListener('offline',()=>{online.value=false});if('serviceWorker' in navigator)navigator.serviceWorker.register('/meditoos-sw.js',{updateViaCache:'none'}).then(registration=>registration.update().catch(()=>{})).catch(()=>{localWarning.value='فعال‌سازی دسترسی آفلاین ممکن نشد؛ سبد محلی همچنان حفظ می‌شود.'})})
const orders = ref([]), busy = ref(false), showPassword = ref(false)
const historyLoading=ref(false), historyLoaded=ref(false), historyError=ref('')
const confirmedOrderId=ref('')
async function history(){
 if(historyLoading.value||!user.value)return
 const owner=user.value
 historyLoading.value=true
 historyError.value=''
 try{
  const result=await $fetch('/api/orders',{timeout:8000})
  if(user.value!==owner)return
  if(!Array.isArray(result))throw new Error('Invalid order history response')
  orders.value=result
  historyLoaded.value=true
 }catch(e){
  if(user.value!==owner)return
  if((e?.statusCode||e?.response?.status)===401){user.value=null;orders.value=[];historyLoaded.value=false;return}
  historyError.value=historyLoaded.value?'وضعیت تازه دریافت نشد. آخرین فهرست را می‌بینید.':'دریافت سفارش‌ها ممکن نشد. دوباره تلاش کنید.'
 }finally{historyLoading.value=false}
}
function add(p){if(p.orderable===false)return;if(cart.value.length>=50&&!cart.value.some(x=>x.id===p.id)){message.value='حداکثر ۵۰ قلم در هر درخواست.';return}const item=cart.value.find(x=>x.id===p.id);if(item)item.quantity=Math.min(1000,item.quantity+1);else cart.value.push({...p,quantity:1});notifyCart(p)}
const user = ref(null)
const email = ref(''), password = ref(''), message = ref('')
onMounted(async () => { try {
 if(panelMode){try{const admin=await $fetch('/api/admin/session',{cache:'no-store',retry:0});if(admin?.role==='admin'){window.location.replace(safeProductionReturn(route.query.production_return)||'/dashboard?mode=owner');return}}catch{}}
 user.value = await $fetch('/api/me');
 if(user.value?.role==='customer'&&route.query.google==='link_required'){window.location.replace('/email-access?mode=verify&next='+authNext.value);return}
 if(panelMode&&user.value?.role==='customer'){window.location.replace('/production/register');return}
 if(view==='orders')await history();if(user.value?.role==='customer'){try{roleProfile.value=await $fetch('/api/customer-home');if(view==='account'&&route.query.home==='1'&&assignedHome.value!=='/account')window.location.assign(assignedHome.value)}catch{}} } catch {} finally {authChecked.value=true} })
const authBusy=ref(false), authMessage=ref('')
const identifier=ref(''),identifierKind=ref(''),identifierPhone=ref(''),smsBusy=ref(false),emailPasswordMode=ref(false),fallbackEmail=ref(''),deliveryFallback=ref('')
function chooseIdentifier(){
 const result=classifyCustomerIdentifier(identifier.value)
 authMessage.value='';deliveryFallback.value=''
 if(!result){authMessage.value='ایمیل معتبر یا شماره همراه ایران را وارد کنید.';return}
 identifierKind.value=result.kind
 if(result.kind==='email'){email.value=result.value;identifierPhone.value='';emailPasswordMode.value=true}
 else{identifierPhone.value=result.value;email.value=''}
}
function restartIdentifier(){
 identifierKind.value='';identifierPhone.value='';emailPasswordMode.value=false;email.value='';password.value='';fallbackEmail.value='';showPassword.value=false;authMessage.value='';deliveryFallback.value=''
 smsEntry.value?.closeEmbedded()
}
function useEmailPassword(){emailPasswordMode.value=true;authMessage.value=''}
function useEmailCode(){emailPasswordMode.value=false;password.value='';authMessage.value='';deliveryFallback.value=''}
function phonePassword(){identifierKind.value='phone-password';password.value='';authMessage.value=''}
function smsUnavailable(){
 if(identifierKind.value!=='phone')return
 deliveryFallback.value='ارسال کد پیامکی فعلاً ممکن نیست.'
 if(emailOtpChecked.value&&!emailOtpEnabled.value){phonePassword();deliveryFallback.value+=' ورود ایمیلی نیز در دسترس نیست؛ با رمز قبلی حساب وارد شوید.'}
 else{identifierKind.value='phone-fallback';fallbackEmail.value=''}
}
watch([emailOtpChecked,emailOtpEnabled],([checked,enabled])=>{if(!checked||enabled)return;if(identifierKind.value==='phone-fallback'){phonePassword();deliveryFallback.value='ارسال پیامک و کد ایمیلی فعلاً ممکن نیست؛ با رمز قبلی حساب وارد شوید.'}else if(identifierKind.value==='email'&&!emailPasswordMode.value)emailUnavailable()})
function fallbackToEmail(){
 const result=classifyCustomerIdentifier(fallbackEmail.value)
 if(result?.kind!=='email'){authMessage.value='ایمیل معتبر را وارد کنید.';return}
 identifierKind.value='email';email.value=result.value;password.value='';authMessage.value=''
 emailPasswordMode.value=emailOtpChecked.value&&!emailOtpEnabled.value
 if(emailPasswordMode.value)deliveryFallback.value='ارسال کد ایمیلی فعلاً ممکن نیست؛ با رمز قبلی حساب وارد شوید.'
}
function emailUnavailable(){useEmailPassword();deliveryFallback.value='ارسال کد ایمیلی فعلاً ممکن نیست؛ با رمز قبلی حساب وارد شوید.'}
async function authenticate(){
 if(authBusy.value)return
 authMessage.value='';if(!online.value){authMessage.value='ورود نیاز به اتصال دارد؛ سبد محفوظ است.';return}
 const phoneLogin=identifierKind.value==='phone-password'
 if(!password.value||password.value.length>128)return
 authBusy.value=true
 try{
  if(!phoneLogin&&!workshopLogin.value&&await verifiedOwnerPassword($fetch,email.value,password.value)){password.value='';window.location.replace(safeProductionReturn(route.query.production_return)||'/dashboard?mode=owner');return}
  const result=await $fetch(phoneLogin?'/api/customer-sms/password':'/api/login',{method:'POST',body:phoneLogin?{phone:identifierPhone.value,password:password.value}:{email:email.value,password:password.value},retry:0})
  if(!result?.user)throw Error('نشست ورود ایجاد نشد')
  const me=await $fetch('/api/me',{cache:'no-store',retry:0});if(me?.id!==result.user.id)throw Error('session not confirmed')
  user.value=me;password.value='';authMessage.value='ورود موفق';
  if(route.query.google==='link_required'&&googleLinkEmail.value===me.email&&me.role==='customer'){window.location.assign('/email-access?mode=verify&next='+authNext.value);return}
  window.location.assign(workshopLogin.value||postCustomerAuth(authNext.value))
 }catch(e){
  const status=e.statusCode||e.response?.status
  authMessage.value=status===429?'لطفاً کمی بعد دوباره تلاش کنید.':status===401?'شناسه و رمز قبلی حساب را بررسی کنید. اگر رمز تعیین نکرده‌اید باید با روش تأیید فعال وارد شوید.':(!status||status>=500)?'ورود با رمز عبور موقتاً در دسترس نیست. اطلاعات سبد محفوظ است؛ از روش دیگر یا پشتیبانی استفاده کنید.':'شناسه و رمز عبور را بررسی کنید.'
 }finally{authBusy.value=false}
}
function profileSessionEnded(){clearOperatorDrafts();user.value=null;roleProfile.value=null;orders.value=[];historyLoaded.value=false;historyError.value='';confirmedOrderId.value='';authMessage.value='رمز ذخیره شد. برای امنیت دوباره وارد شوید.'}
async function logout(){try{await $fetch('/api/logout',{method:'POST'});user.value=null;roleProfile.value=null;clearOperatorDrafts();orders.value=[];historyLoaded.value=false;historyError.value='';confirmedOrderId.value='';authMessage.value='از حساب خارج شدید.'}catch{authMessage.value='خروج ممکن نیست. دوباره تلاش کنید.'}}
let pendingOrder=null
function orderKey(items){
 const fingerprint=JSON.stringify([String(user.value.id),items.map(x=>[x.product_id,x.quantity]).sort((a,b)=>a[0]-b[0])])
 try{const saved=JSON.parse(localStorage.getItem('meditoos-pending-order')||'null');if(saved?.fingerprint===fingerprint&&typeof saved.key==='string')pendingOrder=saved}catch{}
 if(pendingOrder?.fingerprint!==fingerprint){pendingOrder={fingerprint,key:crypto.randomUUID()};try{localStorage.setItem('meditoos-pending-order',JSON.stringify(pendingOrder))}catch{}}
 return pendingOrder.key
}
async function order(){if(busy.value||!cartReady.value)return;if(!user.value){message.value='ابتدا وارد حساب کاربری شوید.';return}if(!online.value){message.value='سبد روی دستگاه محفوظ است؛ برای ثبت نهایی اتصال لازم است.';return}busy.value=true;try{const items=cart.value.map(p=>({product_id:p.id,quantity:p.quantity})),request_key=orderKey(items);const result=await $fetch('/api/orders',{method:'POST',body:{items,request_key}});if(result?.id==null||String(result.id).trim()==='')throw Error('Order reference missing');cart.value=[];pendingOrder=null;try{localStorage.removeItem('meditoos-pending-order')}catch{}confirmedOrderId.value=String(result.id);message.value='درخواست خرید ثبت شد. پرداختی انجام نشده است.'}catch(e){message.value=e.statusCode===401?'ابتدا وارد حساب کاربری شوید.':e.statusCode===400?'اقلام و تعداد سفارش را بررسی کنید یا صفحه را تازه کنید.':e.statusCode===409?'درخواست قبلی با اقلام متفاوت ثبت شده؛ سفارش‌های خود را بررسی کنید.':'نتیجه ثبت سفارش نامشخص است؛ با همان سبد دوباره تلاش کنید تا سفارش تکراری نشود.'}finally{busy.value=false}}
const query=ref(view==='home'&&typeof route.query.q==='string'?route.query.q.slice(0,120):''),group=ref('همه محصولات'),selected=ref(null),sort=ref('default'),limit=ref(24),favorites=ref([]),onlyFavorites=ref(false),compare=ref([]),showCompare=ref(false)
const activeCatalog=computed(()=>(products.value||[]))
// Default landing showcases products with genuine matched photos only; explicit full catalog and keyword searches retain every item.
const photoBrowse=computed(()=>view==='home'&&route.query.catalog!=='all'&&!query.value.trim())
const browseCatalog=computed(()=>photoBrowse.value?homePhotoProducts.value:activeCatalog.value)
const detailProduct=computed(()=>activeCatalog.value.find(p=>String(p.id)===String(route.params.id)))
if(import.meta.server&&view==='product'&&!error.value&&!detailProduct.value){
 setResponseStatus(useRequestEvent(),404)
}
const relatedProducts=computed(()=>detailProduct.value?activeCatalog.value.filter(p=>p.id!==detailProduct.value.id&&p.group===detailProduct.value.group).slice(0,4):[])
const detailQty=ref(1),detailOrderMode=ref('single')
const detailPackSize=computed(()=>outerPackSize(detailProduct.value))
const detailPackUnit=computed(()=>outerPackUnit(detailProduct.value))
const detailExisting=computed(()=>cart.value.find(p=>p.id===detailProduct.value?.id)?.quantity??0)
const detailMaxQty=computed(()=>maxEntryQuantity(detailOrderMode.value,detailPackSize.value,detailExisting.value))
const detailMaxPacks=computed(()=>maxEntryQuantity('pack',detailPackSize.value,detailExisting.value))
const normalizedDetailQty=computed(()=>clampEntryQuantity(detailQty.value,detailMaxQty.value))
const detailBaseQty=computed(()=>requestedBaseUnits(detailOrderMode.value,normalizedDetailQty.value,detailPackSize.value,detailExisting.value))
const detailTotalRials=computed(()=>estimateOrderRials(detailProduct.value?.price_rial,detailBaseQty.value))
const packNumber=n=>Number(n).toLocaleString('fa-IR')
function setDetailMode(mode){if(mode!=='single'&&(mode!=='pack'||detailMaxPacks.value<1))return;detailOrderMode.value=mode;detailQty.value=1;message.value=''}
function changeDetailQty(delta){detailQty.value=clampEntryQuantity(normalizedDetailQty.value+delta,detailMaxQty.value)}
function normalizeDetailQty(){detailQty.value=normalizedDetailQty.value}
watch(()=>detailProduct.value?.id,()=>{detailOrderMode.value='single';detailQty.value=1})
const headerQuery=view==='home'?query:ref('')
suggestionQuery.value=headerQuery.value
watch(headerQuery,value=>{searchActive.value=-1;clearTimeout(suggestionTimer);suggestionTimer=setTimeout(()=>{suggestionQuery.value=value},120)})
function searchSite(){closeSearch();const q=headerQuery.value.trim().slice(0,120);if(view==='home'){query.value=q;go('catalog')}else window.location.assign('/?q='+encodeURIComponent(q)+'#catalog')}
onMounted(()=>{if(view==='home'){if(route.hash==='#product-viewer'){diagramVisible.value=true;nextTick(()=>document.getElementById('product-viewer')?.scrollIntoView())}if(query.value.trim())nextTick(()=>document.getElementById('catalog')?.scrollIntoView())}})
function addDetail(){const p=detailProduct.value;if(!p||p.orderable===false)return;const item=cart.value.find(x=>x.id===p.id),n=requestedBaseUnits(detailOrderMode.value,detailQty.value,detailPackSize.value,item?.quantity??0);if(n===null){message.value='تعداد درخواستی معتبر نیست یا از سقف ۱۰۰۰ '+detailPackUnit.value+' در سبد بیشتر است.';return}if(!item&&cart.value.length>=50){message.value='حداکثر ۵۰ قلم در هر درخواست.';return}if(item)item.quantity+=n;else cart.value.push({...p,quantity:n});message.value=packNumber(n)+' '+detailPackUnit.value+' به سبد خرید اضافه شد.';detailQty.value=clampEntryQuantity(detailQty.value,detailMaxQty.value);notifyCart(p)}
const origin='https://meditoos.ir'
const organizationRecord={'@context':'https://schema.org','@type':'Organization','@id':origin+'/#organization',name:'مدیتوس',legalName:'توسعه تجهیز صبا',url:origin+'/',logo:origin+'/meditoos-icon-192.png',telephone:'+98-21-91015246',contactPoint:{'@type':'ContactPoint',telephone:'+98-21-91015246',contactType:'customer support',availableLanguage:'fa'}}
const websiteRecord={'@context':'https://schema.org','@type':'WebSite','@id':origin+'/#website',name:'مدیتوس',alternateName:'Meditoos',url:origin+'/',inLanguage:'fa-IR',publisher:{'@id':origin+'/#organization'}}
const seoProduct=computed(()=>view==='product'?detailProduct.value:null)
const detailPhoto=computed(()=>approvedProductPhoto(seoProduct.value?.id))
const productRecord=computed(()=>storefrontProductRecord(seoProduct.value))
const canonicalUrl=computed(()=>view==='home'?origin+'/':seoProduct.value?origin+'/products/'+seoProduct.value.id:null)
const seoTitle=computed(()=>seoProduct.value?seoProduct.value.name+' | مدیتوس':view==='home'?'مدیتوس | پوشاک پزشکی و منسوجات بیمارستانی صبا':view==='customer-profile'?'تکمیل حساب | مدیتوس':view==='additional-catalog'?(additionalProductBySlug(route.query.model)?.name||'سایر محصولات تولیدی صبا')+' | مدیتوس':'مدیتوس')
const seoDescription=computed(()=>seoProduct.value
  ?String(seoProduct.value.description||('مشخصات و درخواست استعلام '+seoProduct.value.name+' از فروشگاه مدیتوس.')).replace(/\s+/g,' ').trim().slice(0,160)
  :view==='home'?'کاتالوگ پوشاک پزشکی و منسوجات بیمارستانی توسعه تجهیز صبا؛ بررسی گان، اسکراب، شان و ملحفه، استعلام قیمت و ثبت درخواست خرید در مدیتوس.':undefined)
useSeoMeta({title:()=>seoTitle.value,description:()=>seoDescription.value,ogTitle:()=>seoTitle.value,ogSiteName:'مدیتوس',ogDescription:()=>seoDescription.value,ogUrl:()=>canonicalUrl.value||undefined,ogImage:()=>detailPhoto.value||undefined,robots:()=>canonicalUrl.value?'index, follow':'noindex, follow'})
useHead(()=>({link:canonicalUrl.value?[{rel:'canonical',href:canonicalUrl.value}]:[],script:productRecord.value?[{type:'application/ld+json',key:'meditoos-product',textContent:safeProductJsonLd(productRecord.value)}]:view==='home'?[{type:'application/ld+json',key:'meditoos-organization',textContent:safeProductJsonLd(organizationRecord)},{type:'application/ld+json',key:'meditoos-website',textContent:safeProductJsonLd(websiteRecord)}]:[]}))
const filters=ref({}),pricedOnly=ref(false)
const availableFilters=computed(()=>filterLabels.map(label=>({label,options:filterOptions(browseCatalog.value,label)})).filter(f=>f.options.length))
function clearFilters(){filters.value={};pricedOnly.value=false;group.value='همه محصولات';query.value='';onlyFavorites.value=false;limit.value=24}
function showCatalog(){clearFilters();go('catalog')}
function toggleFavorite(p){favorites.value=favorites.value.includes(p.id)?favorites.value.filter(id=>id!==p.id):[...favorites.value,p.id];try{localStorage.setItem('meditoos-favorites',JSON.stringify(favorites.value))}catch{localWarning.value='ذخیره علاقه‌مندی‌ها ممکن نیست.'}}
function toggleCompare(p){if(compare.value.includes(p.id))compare.value=compare.value.filter(id=>id!==p.id);else if(compare.value.length<3)compare.value=[...compare.value,p.id];else message.value='حداکثر سه محصول را مقایسه کنید.'}
const compared=computed(()=>(products.value||[]).filter(p=>compare.value.includes(p.id)))
onMounted(()=>{try{const saved=JSON.parse(localStorage.getItem('meditoos-favorites')||'[]');if(Array.isArray(saved))favorites.value=saved.filter(Number.isSafeInteger)}catch{}})
watch([query,group,sort,onlyFavorites,filters,pricedOnly,photoBrowse],()=>{limit.value=24},{deep:true})
const groups=computed(()=>['همه محصولات',...new Set([...browseCatalog.value.map(p=>p.group).filter(Boolean),...(query.value.trim()?additionalProductGroups:[])])])
const lexicalMatched=computed(()=>storefrontSearchResults(browseCatalog.value,query.value,{group:group.value,filters:filters.value,pricedOnly:pricedOnly.value,onlyFavorites:onlyFavorites.value,favorites:favorites.value,sort:sort.value}))
const semanticResults=ref(null),semanticBusy=ref(false);let semanticEpoch=0
const semanticAllowed=computed(()=>query.value.trim().includes(' ')&&group.value==='همه محصولات'&&sort.value==='default'&&!onlyFavorites.value&&!pricedOnly.value&&!Object.values(filters.value).some(v=>Array.isArray(v)?v.length:Boolean(v)))
watch([query,group,sort,onlyFavorites,filters,pricedOnly],()=>{semanticEpoch++;semanticResults.value=null;semanticBusy.value=false},{deep:true})
const matched=computed(()=>rerankStorefrontMatches(lexicalMatched.value,semanticAllowed.value&&semanticResults.value?.mode==='rerank'?semanticResults.value.ids:[]))
watch(suggestions,()=>{searchActive.value=-1})
const semanticSuggestions=computed(()=>semanticAllowed.value&&semanticResults.value?.mode==='similar'&&!lexicalMatched.value.length?semanticResults.value.ids.map(id=>activeCatalog.value.find(p=>p.id===id)).filter(Boolean):[])
async function checkSemantic(){if(!semanticAllowed.value||semanticBusy.value)return;const q=query.value.trim(),epoch=++semanticEpoch;semanticBusy.value=true;semanticResults.value=null;try{const data=await $fetch('/api/product-semantic-search',{method:'POST',body:{query:q},retry:0});if(epoch===semanticEpoch&&q===query.value.trim()&&semanticAllowed.value&&Array.isArray(data?.ids))semanticResults.value=data}catch{}finally{if(epoch===semanticEpoch)semanticBusy.value=false}}
const visible=computed(()=>matched.value.slice(0,limit.value).map(r=>r.product))
const qty=computed(()=>cart.value.reduce((n,p)=>n+(Number(p.quantity)||0),0))
// Display only: preserve the exact rial amount for sorting, cart math and orders.
const displayToman=displayRetailToman
const price=p=>p.price_rial==null?'استعلام قیمت':displayToman(p.price_rial)
const liveProduct=p=>activeCatalog.value.find(x=>x.id===p.id)
const cartTotals=computed(()=>cartSummary(cart.value,activeCatalog.value))
const cartReady=computed(()=>cart.value.length>0&&cart.value.every(p=>validCartItem(p,activeCatalog.value)))
function changeQty(p,delta){p.quantity=Math.max(1,Math.min(1000,(Number(p.quantity)||1)+delta))}
const orderStatus=s=>({pending:'در انتظار بررسی',approved:'تأیید درخواست',cancelled:'لغو شده'}[s]||'وضعیت نامشخص')
async function go(id){if(view==='home'&&id==='product-viewer'){diagramVisible.value=true;await nextTick()}if(id==='basket'){window.location.assign('/cart');return}if(id==='account'){window.location.assign(user.value?'/account':view==='cart'?'/login?next=cart':'/login');return}if(view!=='home'&&['catalog','buying-guide'].includes(id)){window.location.assign(id==='catalog'?'/?catalog=all#catalog':'/#'+id);return}document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}
onMounted(()=>{try{const saved=JSON.parse(localStorage.getItem('meditoos-goods-cart')||'[]');if(Array.isArray(saved))cart.value=saved.filter(x=>Number.isSafeInteger(x.id)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=1000).slice(0,50).map(x=>({...((products.value||[]).find(p=>p.id===x.id)||{id:x.id,name:'محصول قبلی — نیازمند بررسی',price_rial:null}),quantity:x.quantity}));restored.value=true}catch{localWarning.value='خواندن سبد محلی ناموفق بود؛ داده قبلی بازنویسی نشد.'}})
watch(cart,items=>{if(import.meta.client&&restored.value)try{localStorage.setItem('meditoos-goods-cart',JSON.stringify(items.map(p=>({id:p.id,quantity:p.quantity}))))}catch{localWarning.value='ذخیره سبد روی دستگاه ممکن نیست.'}},{deep:true,flush:'sync'})

const footerMapEl=ref(null), footerMapState=ref('idle')
let footerMap, footerMapClosed=false, footerTileTimer
function loadFooterLeafletAsset(tag, attrs){return new Promise((resolve,reject)=>{
  const el=document.createElement(tag);Object.assign(el,attrs,{crossOrigin:'anonymous'})
  const timer=setTimeout(()=>{el.remove();reject(new Error('Map asset timeout'))},10000)
  el.onload=()=>{clearTimeout(timer);resolve()}
  el.onerror=()=>{clearTimeout(timer);el.remove();reject(new Error('Map asset failed'))}
  document.head.append(el)
})}
async function loadFooterMap(){
  if(footerMapState.value!=='idle')return
  footerMapState.value='loading'
  try{
    const path='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/'
    await Promise.all([
      loadFooterLeafletAsset('link',{rel:'stylesheet',href:path+'leaflet.css',integrity:'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='}),
      loadFooterLeafletAsset('script',{src:path+'leaflet.js',integrity:'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='})
    ])
    if(footerMapClosed||!footerMapEl.value)return
    const L=window.L
    footerMap=L.map(footerMapEl.value,{scrollWheelZoom:false}).setView([35.61856,51.19485],15)
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
    tiles.once('tileload',()=>{clearTimeout(footerTileTimer);footerMapState.value='ready'})
    footerTileTimer=setTimeout(()=>{footerMapState.value='error';footerMap?.remove();footerMap=null},12000)
    tiles.addTo(footerMap)
  }catch{if(!footerMapClosed){footerMapState.value='error';footerMap?.remove();footerMap=null}}
}
onBeforeUnmount(()=>{footerMapClosed=true;clearTimeout(footerTileTimer);footerMap?.remove()})
useVisibleLiveRefresh(async()=>{await fetchCatalog();return !error.value},{enabled:()=>!catalogPending.value&&(!deferCatalog||!!headerQuery.value.trim()||!!products.value?.length),interval:180000,scopes:['storefront']})
</script>
<template><header v-if="!workshopLogin&&!panelMode"><div class="store-contact-bar" aria-label="دسترسی سریع فروشگاه"><a href="tel:+982191015246"><span>شماره تماس فروشگاه و پشتیبانی:</span> <bdi dir="ltr">02191015246</bdi></a><div class="header-account" aria-label="حساب کاربری"><template v-if="user"><a href="/account">حساب کاربری</a><button type="button" class="header-logout" @click="logout">خروج</button></template><a v-else href="/login">ورود / ثبت‌نام</a></div><p v-if="view!=='login'&&view!=='account'&&authMessage" class="header-account-status" role="status">{{authMessage}}</p></div><nav><a class="brand" href="/"><img src="/meditoos-icon.png" alt="" width="44" height="44"> <span class="brand-wordmark">مدیتوس<small>پوشاک و ملزومات پزشکی</small></span></a><button class="nav-button" @click="go('catalog')">محصولات</button><a class="nav-button other-catalog-nav" href="/production-catalog">سایر محصولات تولیدی</a><a v-if="!customerApp&&user&&roleProfile?.state==='active'&&assignedHome!=='/account'&&view!=='account'" :href="assignedHome">تولیدیار صبا</a><a v-if="!customerApp" href="/panel-login">ورود به پنل</a><a class="cart-button page-link" href="/cart">سبد خرید ({{qty}})</a></nav><div class="store-searchbar"><form ref="searchForm" @submit.prevent="searchSite" @focusout="e=>{if(!e.currentTarget.contains(e.relatedTarget))closeSearch()}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input v-model="headerQuery" type="search" maxlength="120" role="combobox" aria-autocomplete="list" aria-label="جستجوی سراسری کالا" placeholder="نام کالا، مدل یا اندازه را جستجو کنید" @focus="searchOpen=true;loadSearchCatalog()" @input="searchOpen=true;loadSearchCatalog()" @keydown="searchKeys" :aria-expanded="suggestionExpanded" aria-controls="search-suggestions-list" :aria-activedescendant="suggestionExpanded&&searchActive>=0&&suggestions[searchActive]?'search-option-'+suggestions[searchActive].key:undefined"><button type="submit">جستجو</button><div v-if="suggestionExpanded" id="search-suggestions" class="search-suggestions"><small>پیشنهادهای جستجو</small><div id="search-suggestions-list" role="listbox" aria-label="پیشنهاد کالا"><a v-for="(r,i) in suggestions" :id="'search-option-'+r.key" :key="r.key" :href="r.href" role="option" :aria-selected="searchActive===i" tabindex="-1" :class="{active:searchActive===i}"><ProductDiagram v-if="!r.information&&displayPhotoCandidates(r.product).length" :product="r.product" compact prefer-photo photo-only/><span class="suggestion-text"><strong>{{r.name}}</strong><small>{{r.subtitle}}</small></span><span aria-hidden="true">←</span></a></div><p v-if="!searchSettled||catalogPending" role="status">در حال بررسی محصولات…</p><p v-else-if="error" role="status">دریافت محصولات ممکن نشد؛ جستجو را دوباره امتحان کنید.</p><p v-else-if="!suggestions.length" role="status">محصول مشابهی پیدا نشد.</p><button type="submit" class="suggest-all">مشاهده همه نتایج</button></div></form><a href="/#buying-guide">راهنمای خرید</a><a href="/orders">پیگیری سفارش</a><a href="/about">درباره ما</a><a href="/services">خدمات</a></div></header><main :class="{'storefront-home':view==='home'}"><p v-if="!online" role="status" class="muted">ارتباط اینترنت قطع است؛ سبد خرید روی دستگاه نگه داشته می‌شود. پس از اتصال، برای ثبت نهایی به سبد برگردید.</p><p v-if="localWarning" role="alert">{{localWarning}}</p><section v-if="view==='home'" class="hero editorial" :class="{'hero-no-photo':!heroProduct}"><div><small>Meditoos · پوشاک پزشکی</small><h1>مدیتوس؛ {{heroText.title}}</h1><p>{{heroText.description}}</p><div class="hero-actions"><button class="hero-button" @click="showCatalog">مشاهده محصولات صبا</button><a class="hospital-hero-link" href="#hospital-purchasing">خرید عمدهٔ بیمارستانی</a><a v-if="heroProduct" class="hero-detail-link" :href="'/products/'+heroProduct.id">جزئیات محصول ←</a><a href="#contact-info" class="hero-contact-link"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v2.8a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11 18.6a19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.8A2 2 0 0 1 4 1.7h2.8a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 2l-1.2 1.2a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2-.6l2.8.5a2 2 0 0 1 2.5 2.8z"/></svg> ارتباط با ما</a></div></div><div v-if="heroProduct" class="hero-showcase"><div class="hero-visual-label">کاتالوگ تصویری صبا</div><ProductDiagram v-if="heroProduct" :product="heroProduct" compact prefer-photo photo-only @photo-unavailable="homePhotoFailed"/><div class="hero-visual-caption"><strong>{{heroProduct?.name||'پوشاک پزشکی'}}</strong><small>عکس واقعی محصول</small></div><button v-if="heroProduct" class="hero-visual-button" @click="openVisual(heroProduct)">مشاهده اجزای محصول ←</button><div v-if="heroSlides.length>1" class="hero-pager"><button type="button" aria-label="ویترین قبلی" @click="moveHero(-1)">‹</button><button v-for="(slide,i) in heroSlides" :key="slide.id" type="button" class="hero-dot" :aria-label="slide.label" :aria-pressed="heroIndex===i" @click="heroIndex=i"></button><button type="button" aria-label="ویترین بعدی" @click="moveHero(1)">›</button></div></div></section><div v-if="view==='home'" class="benefits"><div><span class="benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/></svg></span><span class="benefit-copy">کاتالوگ اصلی صبا<small>محصولات قابل فروش</small></span></div><div><span class="benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.8l2.5-8H6"/><circle cx="9" cy="19" r="1"/><circle cx="18" cy="19" r="1"/></svg></span><span class="benefit-copy">ثبت درخواست خرید<small>استعلام و بررسی قیمت</small></span></div><div><span class="benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/></svg></span><span class="benefit-copy">پیگیری سفارش<small>از طریق حساب کاربری</small></span></div></div><section v-if="view==='login'" id="account" class="account standalone-login"><div v-if="panelMode" class="panel-login-brand"><img src="/meditoos-icon.png" alt="مدیتوس" width="56" height="56"></div><h2 v-if="panelMode">ورود به پنل</h2><h2 v-else-if="workshopLogin">ورود به تولیدیار کارگاه</h2><h2 v-else>ورود به مدیتوس</h2><p v-if="panelMode&&!user&&!identifierKind">با ایمیل یا شماره تلفن ادامه دهید؛ رمز یا کد تأیید را انتخاب کنید. اگر حساب ندارید، پس از تأیید کد برایتان ایجاد می‌شود.</p><template v-if="panelMode&&!authChecked"><p role="status">در حال بررسی حساب…</p></template><template v-else-if="user"><p>شما وارد حساب خود شده‌اید.</p><a v-if="panelMode" class="page-link" href="/production/register">ادامه به پنل</a><a v-else-if="workshopLogin" class="page-link" :href="workshopLogin">بازگشت به تولیدیار</a><a v-else-if="route.query.next==='production-register'" class="page-link" href="/production/register">ادامه ثبت‌نام کارگاه</a><a v-else class="page-link" href="/account">حساب من</a></template><template v-else><p v-if="!panelMode&&!identifierKind" class="muted">اگر حساب ندارید، پس از تأیید کد حساب شما ایجاد می‌شود.</p><form v-if="!identifierKind" class="identifier-form" @submit.prevent="chooseIdentifier"><label>ایمیل یا شماره تلفن<input v-model.trim="identifier" type="text" autocomplete="username" dir="ltr" maxlength="254" placeholder="name@example.com یا 09123456789" required></label><button type="submit">ادامه</button></form><button v-else-if="identifierKind==='phone'" type="button" class="secondary" :disabled="authBusy||smsBusy" @click="restartIdentifier">تغییر شماره</button><div v-else class="identifier-summary"><span><bdi>{{identifierKind==='email'?email:identifierPhone}}</bdi></span><button type="button" class="secondary" :disabled="authBusy||smsBusy" @click="restartIdentifier">تغییر</button></div>
<p v-if="deliveryFallback" class="notice" role="status">{{deliveryFallback}}</p>
<form v-if="identifierKind==='phone-fallback'" class="identifier-form" @submit.prevent="fallbackToEmail"><label>ایمیل حساب<input v-model.trim="fallbackEmail" type="email" autocomplete="email" dir="ltr" maxlength="254" required></label><button type="submit">ادامه با کد ایمیل</button><button type="button" class="secondary" @click="phonePassword">ورود با شماره و رمز قبلی</button></form>
<p v-if="identifierKind==='email'&&!emailOtpChecked&&!emailPasswordMode" role="status">در حال بررسی ورود ایمیلی…</p>
<EmailOtpEntry v-if="identifierKind==='email'&&emailOtpEnabled&&!emailPasswordMode" :key="email" :email="email" :online="online" :panel-mode="panelMode" @busy-change="authBusy=$event" @use-password="useEmailPassword" @unavailable="emailUnavailable"/>
<form v-if="identifierKind==='phone-password'||identifierKind==='email'&&(emailPasswordMode||emailOtpChecked&&!emailOtpEnabled)" @submit.prevent="authenticate"><label>رمز قبلی حساب<input v-model="password" autocomplete="current-password" aria-label="رمز عبور" maxlength="128" :type="showPassword?'text':'password'" required placeholder="رمز عبور"></label><button type="button" class="secondary" @click="showPassword=!showPassword">{{showPassword?'پنهان کردن رمز':'نمایش رمز'}}</button><button :disabled="authBusy">{{authBusy?'در حال ورود…':'ورود با رمز'}}</button><p class="muted">این روش فقط برای حسابی است که قبلاً رمز تعیین کرده است. حساب جدید به تأیید ایمیل یا شماره نیاز دارد.</p></form>
<button v-if="identifierKind==='phone-password'" type="button" class="secondary" @click="restartIdentifier">ورود با ایمیل و رمز</button>
<button v-if="identifierKind==='email'&&emailOtpEnabled&&emailPasswordMode" type="button" class="secondary" :disabled="authBusy" @click="useEmailCode">ورود / ثبت‌نام با کد ایمیل</button>
<SmsCustomerEntry v-if="!user" ref="smsEntry" :online="online" embedded :embedded-phone="identifierKind==='phone'?identifierPhone:''" :panel-mode="panelMode" @busy-change="smsBusy=$event" @availability="smsResetReady=$event" @use-email="smsUnavailable" @unavailable="smsUnavailable"/></template><p role="status">{{authMessage}}</p><details v-if="!workshopLogin&&!user&&identifierKind!=='phone'" class="recovery"><summary>رمز عبورم را فراموش کرده‌ام</summary>
<p v-if="!emailAccessEnabled&&!smsResetReady">بازیابی خودکار رمز در حال حاضر فعال نیست. از پشتیبانی راهنمایی بگیرید و رمز یا کد تأییدتان را برای کسی نفرستید.</p>
<a v-if="emailAccessEnabled" class="page-link" :href="'/email-access?mode=reset&next='+authNext">{{emailAccessPublic?'بازیابی با ایمیل تأییدشده':'بازیابی آزمایشی با ایمیل'}}</a><p v-if="emailAccessEnabled&&!emailAccessPublic" class="muted">فعلاً فقط حساب آزمایشی مجاز که ایمیل خود را تأیید کرده است می‌تواند از این روش استفاده کند.</p>
<button v-if="smsResetReady" type="button" class="secondary" @click="smsEntry?.recover()">بازیابی با شمارهٔ متصل به حساب</button>
<a class="page-link" href="/contact-us">تماس با پشتیبانی</a></details>
<p v-if="!user&&googleNotice" role="status">{{googleNotice}}</p><div v-if="!workshopLogin&&!user&&identifierKind!=='phone'" class="google-entry"><a v-if="googleEnabled" class="page-link" :href="'/api/customer-google/start?next='+googleNext">ادامه با گوگل</a><small v-if="googleEnabled">اگر حساب ندارید، پس از تأیید جیمیل توسط گوگل، حساب شما خودکار ساخته می‌شود.</small><template v-else><button type="button" disabled class="secondary">ادامه با گوگل</button><small>ورود با گوگل هنوز فعال نیست.</small></template></div><div v-if="panelMode" class="panel-login-links"><a href="/">بازگشت به فروشگاه</a></div></section><section v-if="view==='customer-profile'" class="standalone-panel"><CustomerProfile v-if="user?.role==='customer'" @session-ended="profileSessionEnded"/><template v-else><h1>تکمیل حساب</h1><p v-if="!authChecked">در حال بررسی حساب…</p><template v-else><p>برای تکمیل اطلاعات وارد حساب مشتری شوید.</p><a class="page-link" href="/login">ورود به مدیتوس</a></template></template></section><section v-if="view==='account'" class="account standalone-panel"><h2>حساب من</h2><p v-if="!authChecked">در حال بررسی حساب…</p><template v-else-if="user"><p>خوش آمدید</p><template v-if="user.role!=='customer'"><p>{{user.name}}</p><p v-if="user.email">{{user.email}}</p></template><CustomerAccountDetails v-if="user.role==='customer'" /><section v-if="user.role==='customer'" aria-label="نقش حساب"><p>نقش حساب: <strong>{{roleProfile?.label||'در دست بررسی'}}</strong></p><p v-if="roleProfile?.state==='pending'">درخواست عضویت صبا منتظر تأیید مدیر است.</p><p v-if="roleProfile?.state==='revoked'">دسترسی صبا فعلاً غیرفعال است.</p><a v-if="assignedHome!=='/account'" class="page-link" :href="assignedHome">ورود به بخش کاری من</a></section><SmsCustomerEntry v-if="user.email&&user.role==='customer'" :online="online" link-mode /><a v-if="emailAccessEnabled && user.email && user.role==='customer'" class="page-link" href="/email-access?next=account">{{emailAccessPublic?'تأیید ایمیل حساب':'تأیید آزمایشی ایمیل حساب'}}</a><div class="account-links"><a class="page-link" href="/orders">سفارش‌های من</a><a class="page-link" href="/cart">سبد خرید</a><a class="page-link" href="/">محصولات</a></div><button class="secondary" @click="logout">خروج از حساب</button><p role="status">{{authMessage}}</p></template><template v-else><p>برای مشاهده حساب خود وارد شوید.</p><a class="page-link" href="/login">ورود / ثبت‌نام</a></template></section><section v-if="view==='home'" id="hospital-purchasing" class="hospital-purchasing" aria-labelledby="hospital-purchasing-title" dir="rtl">
  <div class="hospital-intro">
    <div><p class="hospital-kicker">ویژهٔ واحد خرید بیمارستان‌ها و مراکز درمانی</p>
    <h2 id="hospital-purchasing-title">برای خرید عمده، با مشخصات روشن تصمیم بگیرید</h2>
    <p>مدل و تعداد موردنیاز را مشخص کنید. پیش از سفارش نهایی، موجودی، قیمت و زمان تحویل را از واحد فروش بپرسید.</p></div>
    <div class="hospital-actions">
      <a class="hospital-primary" href="/cart">بررسی و ثبت درخواست خرید</a><a class="hospital-primary" href="/production-order">ثبت سفارش تولید</a>
      <a class="hospital-secondary" href="tel:+982191015246">تماس برای خرید عمده <bdi>۰۲۱ ۹۱۰۱۵۲۴۶</bdi></a>
    </div>
  </div>
  <ol class="hospital-steps">
    <li><span aria-hidden="true">۱</span><div><h3>مدل مناسب را پیدا کنید</h3><p>مشخصات و نمای اجزای هر کالا را در صفحهٔ محصول ببینید.</p><button type="button" class="hospital-text-button" @click="showCatalog">مشاهدهٔ کاتالوگ</button></div></li>
    <li><span aria-hidden="true">۲</span><div><h3>تعداد و بسته‌بندی را مشخص کنید</h3><p>برای سفارش حجیم، تعداد موردنیاز، شهر و زمان مدنظر را به واحد فروش بگویید.</p></div></li>
    <li><span aria-hidden="true">۳</span><div><h3>شرایط را پیش از خرید بررسی کنید</h3><p>قیمت نهایی، امکان تحویل و اطلاعات موردنیاز واحد خرید را قبل از سفارش استعلام کنید.</p><a href="#buying-guide">راهنمای خرید سازمانی</a></div></li>
  </ol>
</section>
<section v-if="view==='home'&&visualCollections.length" class="visual-collections"><div class="section-title"><div><small>انتخاب سریع</small><h2>دنیای محصولات صبا</h2></div></div><div class="visual-collection-grid"><button v-for="g in visualCollections" :key="g.id" class="visual-collection" @click="openVisual(g.product)"><ProductDiagram :product="g.product" compact prefer-photo photo-only @photo-unavailable="homePhotoFailed"/><strong>{{g.label}}</strong><small>{{g.sub}} · مشاهده اجزا ←</small></button></div></section><section v-if="view==='home'" class="garment-gallery" aria-labelledby="garment-gallery-title" dir="rtl">
  <h2 id="garment-gallery-title">نگاهی به پوشاک پزشکی</h2>
  <p>تصاویر نمونه‌اند. برای مشخصات، رنگ و اجزای هر مدل به صفحهٔ همان محصول مراجعه کنید.</p>
  <figure class="garment-editorial"><img src="/media/garment-gallery/surgical-team.webp?v=2" alt="تصویر نمایشی اسکراب پزشکی زنانه" width="960" height="640" loading="lazy" decoding="async" /><figcaption>اسکراب پزشکی زنانه <small>تصویر نمایشی</small></figcaption></figure>
  <div class="garment-gallery-grid">
    <figure><img src="/media/garment-gallery/gown.webp" alt="نمونهٔ گان پزشکی آستین‌بلند" width="480" height="480" loading="lazy" decoding="async" /><figcaption>گان پزشکی</figcaption></figure>
    <figure><img src="/media/garment-gallery/set.webp" alt="نمونهٔ گان و شلوار بیمار" width="480" height="480" loading="lazy" decoding="async" /><figcaption>پوشاک بیمار</figcaption></figure>
    <figure><img src="/media/garment-gallery/drape.webp" alt="نمونهٔ شان پزشکی تاشده" width="480" height="480" loading="lazy" decoding="async" /><figcaption>شان پزشکی</figcaption></figure>
  </div>
</section>
<section v-if="view==='home'&&featuredProducts.length" class="featured-shelf"><div class="section-title"><div><small>پیشنهاد برای بررسی و مقایسه</small><h2>منتخب محصولات صبا</h2></div><a class="shelf-all" href="/?catalog=all#catalog">همه محصولات ←</a></div><div class="shelf-track"><article v-for="p in featuredProducts" :key="p.id" class="shelf-item"><a :href="'/products/'+p.id"><ProductDiagram :product="p" compact prefer-photo photo-only @photo-unavailable="homePhotoFailed"/><strong>{{p.name}}</strong><span v-if="isOriginalMeditoos(p.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span></a><small>{{price(p)}}</small><button v-if="p.orderable!==false" @click="add(p)">افزودن به سبد +</button></article></div></section><section v-if="view==='home'&&recentProducts.length" class="recent-shelf"><div class="section-title"><h2>آخرین کالاهای مشاهده‌شده</h2><button class="secondary" @click="clearRecent">پاک کردن</button></div><div class="shelf-track"><a v-for="p in recentProducts" :key="p.id" class="recent-tile" :href="'/products/'+p.id"><ProductDiagram :product="p" compact prefer-photo photo-only @photo-unavailable="homePhotoFailed"/><strong>{{p.name}}</strong><span v-if="isOriginalMeditoos(p.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span></a></div></section><section v-if="view==='home'&&diagramVisible&&products?.length" id="product-viewer" class="visual-catalog"><div class="section-title"><div><small>شناخت اجزای کالا</small><h2>نمای گرافیکی محصولات صبا</h2></div><label class="visual-select">انتخاب محصول<select v-model="diagramId" aria-label="انتخاب محصول برای نمایش گرافیکی"><option :value="null">اولین محصول</option><option v-for="p in products" :key="p.id" :value="p.id">{{p.name}}</option></select></label></div><ProductDiagram v-if="diagramProduct" :product="diagramProduct"/></section><section v-if="view==='home'" id="catalog"><div class="section-title"><div><small>کاتالوگ توسعه تجهیز صبا</small><h2>{{photoBrowse?'محصولات دارای عکس':'همه محصولات صبا'}}</h2><a v-if="photoBrowse" href="/?catalog=all#catalog" class="other-catalog-jump">مشاهده همه کالاها ←</a><a href="/production-catalog" class="other-catalog-jump">مشاهده سایر محصولات تولیدی ←</a></div><input v-model="query" type="search" maxlength="120" placeholder="جستجوی نام، مدل، رنگ یا اندازه" aria-label="جستجوی محصول"></div><div v-if="semanticAllowed"><button type="button" class="secondary" :disabled="semanticBusy" @click="checkSemantic">{{semanticBusy?'در حال بررسی…':'بررسی نتایج مشابه'}}</button><p v-if="semanticResults?.mode==='lexical'">نتیجه بر اساس جستجوی معمول نمایش داده می‌شود.</p><div v-if="semanticSuggestions.length" class="catalog-controls"><strong>کالاهای مشابه (نه تطبیق دقیق):</strong><a v-for="p in semanticSuggestions" :key="p.id" :href="'/products/'+p.id" class="chip">{{p.name}}</a></div></div><div class="catalog-controls"><label>مرتب‌سازی <select v-model="sort"><option value="default">پیش‌فرض</option><option value="name">نام کالا</option><option value="price">قیمت کمتر</option><option value="price-desc">قیمت بیشتر</option></select></label><button class="chip" :class="{chosen:onlyFavorites}" @click="onlyFavorites=!onlyFavorites">♡ علاقه‌مندی‌ها</button><button class="chip" :disabled="compare.length<2" @click="showCompare=true">مقایسه ({{compare.length}})</button><small>{{matched.length}} نتیجه</small></div><div class="categories"><button type="button" class="chip" :class="{chosen:query.trim().toLowerCase()==='mri'}" @click="clearFilters();query='MRI'">مدل‌های MRI</button><button v-for="g in groups" :key="g" :class="['chip',{chosen:group===g}]" @click="group=g">{{g}}</button></div><div class="product-filters"><label v-for="f in availableFilters" :key="f.label">{{f.label}}<select v-model="filters[f.label]" :aria-label="f.label"><option value="">همه</option><option v-for="v in f.options" :key="v" :value="v">{{v}}</option></select></label><label class="price-filter"><input v-model="pricedOnly" type="checkbox"> فقط دارای قیمت</label><button class="secondary" @click="clearFilters">پاک کردن فیلترها</button></div><p v-if="error">فهرست کالاها باز نشد. اتصال اینترنت را بررسی کنید و <button type="button" @click="retryProducts">دوباره تلاش کنید</button>.</p><p v-else-if="!products?.length">هنوز محصولی برای نمایش موجود نیست.</p><p v-if="!error&&products?.length&&!visible.length">محصولی مطابق جستجو و فیلترهای انتخابی یافت نشد.</p><div class="grid goods-grid"><article v-for="p in visible" :key="p.informationalOnly?'info-'+p.slug:'product-'+p.id" class="goods-card" :class="{'informational-search-card':p.informationalOnly}"><template v-if="p.informationalOnly"><div class="information-search-art"><CatalogLabelVisual :product="p" compact/></div><div class="goods-body"><div class="card-top"><small>{{p.group}}</small></div><h3><a :href="'/production-catalog?model='+encodeURIComponent(p.slug)">{{p.name}}</a></h3><small>{{p.variants.length===1?p.variants[0]:p.variants.length+' گونه ثبت‌شده'}}</small><strong class="catalog-price">فقط مشاهده اطلاعات</strong><div class="card-actions"><a class="product-more" :href="'/production-catalog?model='+encodeURIComponent(p.slug)">مشخصات و برگه معرفی</a></div></div></template><template v-else><button class="product-art" @click="selected=p;rememberProduct(p.id)" :aria-label="'جزئیات '+p.name"><ProductDiagram :product="p" compact prefer-photo :photo-only="photoBrowse" @photo-unavailable="homePhotoFailed"/></button><div class="goods-body"><div class="card-top"><small>{{p.group}}</small><button class="favorite" :aria-label="favorites.includes(p.id)?'حذف علاقه‌مندی':'افزودن علاقه‌مندی'" :aria-pressed="favorites.includes(p.id)" @click="toggleFavorite(p)">{{favorites.includes(p.id)?'♥':'♡'}}</button></div><h3><a class="product-name" :href="'/products/'+p.id">{{p.name}}</a></h3><span v-if="isOriginalMeditoos(p.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span><small v-for="s in specs(p).filter(s=>['مدل','رنگ','اندازه'].includes(s.label)).slice(0,3)" :key="s.label">{{s.label}}: {{s.value}}</small><strong class="catalog-price">{{p.orderable===false?'فقط مشاهده اطلاعات':price(p)}}</strong><div class="card-actions"><a class="product-more" :href="'/products/'+p.id">جزئیات کالا</a><button v-if="p.orderable!==false" class="add" @click="add(p)">افزودن +</button><button class="chip" @click="toggleCompare(p)" :aria-pressed="compare.includes(p.id)">{{compare.includes(p.id)?'حذف مقایسه':'مقایسه'}}</button></div></div></template></article></div><div v-if="matched.length>limit" class="more"><button @click="limit+=24">نمایش کالاهای بیشتر ({{visible.length}} از {{matched.length}})</button></div></section><AdditionalProductionCatalog v-if="view==='home'&&!query.trim()" compact :query="query" :photo-only="photoBrowse"/><AdditionalProductionCatalog v-if="view==='additional-catalog'" :detail-slug="typeof route.query.model==='string'?route.query.model:''"/><section v-if="view==='product'" class="product-page"><nav class="crumbs" aria-label="مسیر صفحه"><a href="/">خانه</a><span> / </span><a href="/?catalog=all#catalog">محصولات</a><span v-if="detailProduct"> / {{detailProduct.group}}</span></nav><p v-if="error">دریافت اطلاعات کالا ممکن نیست.</p><template v-else-if="detailProduct"><div class="product-page-layout"><ProductDiagram :product="detailProduct" prefer-photo/><div class="product-purchase"><small>{{detailProduct.group}}</small><h1>{{detailProduct.name}}</h1><span v-if="isOriginalMeditoos(detailProduct.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span><p class="product-price">{{detailProduct.orderable===false?'فقط مشاهده اطلاعات':price(detailProduct)}}<small v-if="detailProduct.orderable!==false&&detailProduct.price_rial!==null"> برای هر {{detailPackUnit}}</small></p><p v-if="detailProduct.description">{{detailProduct.description}}</p><dl class="product-facts"><div v-for="s in specs(detailProduct)" :key="s.label"><dt>{{s.label}}</dt><dd>{{s.value}}</dd></div><div><dt>تعداد در بسته مادر</dt><dd>{{detailPackSize?packNumber(detailPackSize)+' '+detailPackUnit:'در حال تکمیل'}}</dd></div></dl><template v-if="detailProduct.orderable!==false"><div class="detail-order-box"><div class="product-order-mode" role="group" aria-label="نوع سفارش"><button type="button" class="secondary" :aria-pressed="detailOrderMode==='single'" @click="setDetailMode('single')">تکی ({{detailPackUnit}})</button><button type="button" class="secondary" :aria-pressed="detailOrderMode==='pack'" :disabled="detailMaxPacks<1" @click="setDetailMode('pack')">بسته مادر <small v-if="detailPackSize">({{packNumber(detailPackSize)}} {{detailPackUnit}})</small></button></div><div class="product-quantity"><span id="detail-qty-label">تعداد {{detailOrderMode==='pack'?'بسته':detailPackUnit}}</span><div class="qty-control detail-qty-control" role="group" aria-labelledby="detail-qty-label"><button type="button" class="secondary" aria-label="کاهش تعداد سفارش" :disabled="detailMaxQty<1||normalizedDetailQty<=1" @click="changeDetailQty(-1)">−</button><input v-model.number="detailQty" @blur="normalizeDetailQty" type="number" inputmode="numeric" min="1" :max="Math.max(1,detailMaxQty)" step="1" :disabled="detailMaxQty<1" aria-label="تعداد سفارش"><button type="button" class="secondary" aria-label="افزایش تعداد سفارش" :disabled="detailMaxQty<1||normalizedDetailQty>=detailMaxQty" @click="changeDetailQty(1)">+</button></div></div><p v-if="!detailPackSize" class="muted">تعداد در بسته مادر هنوز تأیید نشده است؛ سفارش تکی ممکن است.</p><p v-else-if="detailMaxPacks<1" class="muted">بسته کامل دیگری در سقف فعلی سبد جا نمی‌شود.</p><p v-if="detailBaseQty!==null" class="pack-order-total">جمع تعداد: <strong>{{packNumber(detailBaseQty)}} {{detailPackUnit}}</strong><span>جمع قیمت: {{detailTotalRials===null?'پس از استعلام':displayRetailToman(detailTotalRials)}}</span></p><p v-else class="muted">سقف ۱۰۰۰ {{detailPackUnit}} در سبد برای این کالا پر شده است.</p><p class="muted">موجودی قابل فروش هنگام بررسی درخواست تأیید می‌شود.</p></div><button class="purchase-action" :disabled="detailBaseQty===null" @click="addDetail">افزودن به سبد درخواست</button><a class="page-link" href="/cart">مشاهده سبد خرید ({{qty}})</a></template><button class="secondary" @click="toggleFavorite(detailProduct)" :aria-pressed="favorites.includes(detailProduct.id)">{{favorites.includes(detailProduct.id)?'♥ حذف از علاقه‌مندی‌ها':'♡ افزودن به علاقه‌مندی‌ها'}}</button><p class="muted">قیمت نهایی، موجودی و شرایط ارسال پس از بررسی درخواست اعلام می‌شود.</p></div></div><figure v-if="String(detailProduct.id)==='2078033'" class="product-label-reference">
  <img src="/media/product-label-reference/2078033.webp" alt="عکس آرشیوی برچسب گان بیمار تک مدیتوس" width="420" height="560" loading="lazy" decoding="async">
  <figcaption><strong>نمونه برچسب گان بیمار تک</strong><small>عکس آرشیویِ برچسب است، نه عکس خود کالا. تعداد و تاریخ‌های روی برچسب فقط مربوط به همین نمونه‌اند.</small></figcaption>
</figure><div v-if="relatedProducts.length" class="related-products"><h2>محصولات مرتبط</h2><div class="visual-collection-grid"><a v-for="p in relatedProducts" :key="p.id" class="visual-collection" :href="'/products/'+p.id"><ProductDiagram :product="p" compact prefer-photo/><strong>{{p.name}}</strong><span v-if="isOriginalMeditoos(p.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span><small>{{price(p)}}</small></a></div></div></template><template v-else><h1>این محصول در کاتالوگ فعال نیست</h1><a href="/?catalog=all#catalog">بازگشت به محصولات</a></template></section><section v-if="view==='cart'" id="basket" class="standalone-panel"><div class="section-title"><h2>سبد خرید ({{qty}})</h2><button class="secondary" @click="showCatalog">ادامه انتخاب محصولات</button></div><p v-if="!cart.length" class="muted">سبد خرید شما خالی است.</p><div v-for="(p,i) in cart" :key="p.id" class="basket-line"><div><strong>{{liveProduct(p)?.name||p.name}}</strong><small v-if="!liveProduct(p)||liveProduct(p).orderable===false" class="basket-alert">این کالا در حال حاضر قابل سفارش نیست؛ از سبد حذف کنید.</small><template v-else><small>{{price(liveProduct(p))}} برای هر {{outerPackUnit(liveProduct(p))}}</small><small>واحد تعداد: {{outerPackUnit(liveProduct(p))}}</small></template></div><div class="qty-control"><button type="button" class="secondary" aria-label="کاهش تعداد" :disabled="busy||p.quantity<=1" @click="changeQty(p,-1)">−</button><input type="number" aria-label="تعداد" v-model.number="p.quantity" :disabled="busy" min="1" max="1000" step="1"><button type="button" class="secondary" aria-label="افزایش تعداد" :disabled="busy||p.quantity>=1000" @click="changeQty(p,1)">+</button></div><button class="secondary" :disabled="busy" @click="cart.splice(i,1)">حذف</button></div><div v-if="cart.length" class="basket-summary"><div class="basket-total"><span>جمع اقلام قیمت‌دار</span><strong dir="rtl">{{displayToman(cartTotals.total)}}</strong></div><p v-if="cartTotals.unpriced">{{cartTotals.unpriced}} قلم نیازمند استعلام قیمت است.</p><p v-if="cartTotals.unavailable" class="basket-alert">اقلام نامعتبر را بررسی کنید.</p><small>مبلغ نهایی، موجودی و هزینه ارسال پس از بررسی درخواست اعلام می‌شود.</small></div><button v-if="!user&&cart.length" @click="go('account')">ورود برای ثبت درخواست</button><button :disabled="busy||!user||!cartReady||!online" @click="order">{{busy?'در حال ثبت…':'ثبت درخواست خرید / پیش‌فاکتور'}}</button><p class="muted">ثبت درخواست به معنی پرداخت، تأیید موجودی یا صدور پیش‌فاکتور رسمی نیست.</p></section><section v-if="view==='orders'" id="my-orders" class="standalone-panel"><h2>سفارش‌های من</h2><p v-if="!authChecked">در حال بررسی حساب…</p><template v-else-if="!user"><p>برای مشاهده سفارش‌ها وارد حساب شوید.</p><a class="page-link" href="/login?next=orders">ورود به حساب</a></template><template v-else><button class="secondary" :disabled="historyLoading" @click="history">{{historyLoading?'در حال دریافت…':'به‌روزرسانی وضعیت'}}</button><p v-if="historyError" role="alert">{{historyError}}</p><p v-else-if="historyLoading&&!historyLoaded" role="status">در حال دریافت سفارش‌ها…</p><p v-else-if="historyLoaded&&!orders.length">سفارشی ثبت نشده است.</p><details v-for="o in orders" :key="o.id" class="customer-order" @toggle="toggleOrderDetails(o.id,$event)"><summary><strong>{{orderStatus(o.status)}}</strong><small>{{o.created_at}}</small></summary><p>شماره پیگیری: <span dir="ltr">{{o.id}}</span></p><CustomerOrderReadiness v-if="user?.role==='customer'&&visibleOrderDetails[o.id]" :order-id="o.id" /><p v-if="o.quote_amount_rial!=null">مبلغ نهایی پیش‌فاکتور: <strong>{{displayToman(o.quote_amount_rial)}}</strong> · {{o.quote_active?'معتبر':'منقضی‌شده'}}. این مبلغ به معنی پرداخت نیست.</p><div v-for="(item,k) in (o.items||[])" :key="k" class="basket-line"><span>{{item.name}}</span><strong>{{item.quantity}} {{outerPackUnit(item)}}</strong></div></details></template></section><section v-if="view==='home'" class="b2b-banner"><div><small>خرید سازمانی و عمده</small><h2>تأمین پوشاک و منسوجات مراکز درمانی</h2><p>محصولات مورد نیاز را انتخاب کنید و درخواست خرید را برای بررسی واحد فروش ارسال کنید.</p><div class="hero-actions"><button @click="showCatalog">انتخاب محصولات</button><a href="/cart">بررسی سبد درخواست ←</a></div></div><div v-if="homePhotoProducts.length" class="b2b-art"><ProductDiagram :product="homePhotoProducts[0]" compact prefer-photo photo-only @photo-unavailable="homePhotoFailed"/></div></section><section v-if="view==='home'" id="buying-guide"><h2>راهنمای خرید و سفارش سازمانی</h2><div class="guide-grid"><details open><summary>چگونه سفارش عمده ثبت کنم؟</summary><p>محصولات و تعداد موردنیاز مرکز درمانی را به سبد اضافه کنید، وارد حساب شوید و درخواست خرید را ثبت کنید. درخواست برای بررسی مدیر ارسال می‌شود.</p></details><details><summary>قیمت و پیش‌فاکتور چگونه مشخص می‌شود؟</summary><p>قیمت‌های ثبت‌شده برای اطلاع اولیه است. اقلام بدون قیمت نیاز به استعلام دارند. مبلغ نهایی و پیش‌فاکتور پس از بررسی واحد فروش مشخص می‌شود.</p></details><details><summary>آیا پرداخت آنلاین فعال است؟</summary><p>خیر. این فروشگاه در حال حاضر درخواست خرید را ثبت می‌کند و پرداخت آنلاین انجام نمی‌دهد.</p></details><details><summary>چگونه وضعیت سفارش را ببینم؟</summary><p>پس از ورود به حساب کاربری، بخش سفارش‌های من را باز کنید. شماره پیگیری، وضعیت و اقلام درخواست نمایش داده می‌شوند.</p></details><details><summary>هزینه ارسال و شرایط مرجوعی چیست؟</summary><p>هزینه، زمان ارسال و شرایط بازگشت کالا باید قبل از تأیید خرید از واحد فروش مشخص شوند. در این نسخه مبلغ یا مهلت قطعی اعلام نمی‌شود.</p></details></div></section><p role="status">{{message}}</p><p v-if="view==='cart'&&confirmedOrderId" class="standalone-panel">شماره پیگیری: <bdi dir="ltr">{{confirmedOrderId}}</bdi> <a class="page-link" href="/orders">پیگیری درخواست خرید</a></p><section v-if="!workshopLogin&&!panelMode" id="contact-info" class="footer-contact-info" aria-labelledby="footer-contact-title">
  <div class="contact-section-heading"><div><span class="contact-kicker">پشتیبانی مدیتوس</span><h2 id="footer-contact-title">ارتباط با ما</h2><p>برای استعلام قیمت، پیگیری خرید یا پیدا کردن نشانی، از اینجا شروع کنید.</p></div><span class="contact-header-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v2.8a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11 18.6a19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.8A2 2 0 0 1 4 1.7h2.8a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 2l-1.2 1.2a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2-.6l2.8.5a2 2 0 0 1 2.5 2.8z"/></svg></span></div>
  <div class="contact-card"><h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v2.8a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11 18.6a19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.8A2 2 0 0 1 4 1.7h2.8a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 2l-1.2 1.2a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2-.6l2.8.5a2 2 0 0 1 2.5 2.8z"/></svg> تماس و پیام</h3><a class="contact-phone" href="tel:+982191015246"><bdi dir="ltr">۰۲۱ ۹۱۰۱۵۲۴۶</bdi></a><a class="contact-form-link" href="/contact"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg> فرم تماس با ما <span aria-hidden="true">←</span></a><address>تهران، احمدآباد مستوفی، حسن‌آباد خالصه، خیابان شقایق، کوچه سایه، پلاک <bdi dir="ltr">۷/۳</bdi><br>کد پستی: ۳۳۱۳۱۹۳۴۱۹</address></div>
  <div class="contact-card contact-map-card"><h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/></svg> نقشه و مسیریابی</h3><p>حسن‌آباد خالصه، احمدآباد مستوفی</p><button v-if="footerMapState==='idle'" type="button" class="footer-map-button" @click="loadFooterMap">نمایش نقشهٔ محدوده</button><div v-if="footerMapState==='loading'||footerMapState==='ready'" ref="footerMapEl" class="footer-map-loc" dir="ltr" role="region" aria-label="نقشهٔ محدودهٔ حسن‌آباد خالصه"></div><small v-if="footerMapState==='loading'" role="status">در حال بارگذاری نقشه…</small><small v-if="footerMapState==='error'" role="status">نقشه بارگذاری نشد؛ از لینک جست‌وجو استفاده کنید.</small><a href="https://www.google.com/maps/search/?api=1&amp;query=%D8%AA%D9%87%D8%B1%D8%A7%D9%86%D8%8C%20%D8%A7%D8%AD%D9%85%D8%AF%D8%A2%D8%A8%D8%A7%D8%AF%20%D9%85%D8%B3%D8%AA%D9%88%D9%81%DB%8C%D8%8C%20%D8%AD%D8%B3%D9%86%E2%80%8C%D8%A2%D8%A8%D8%A7%D8%AF%20%D8%AE%D8%A7%D9%84%D8%B5%D9%87%D8%8C%20%D8%AE%DB%8C%D8%A7%D8%A8%D8%A7%D9%86%20%D8%B4%D9%82%D8%A7%DB%8C%D9%82%D8%8C%20%DA%A9%D9%88%DA%86%D9%87%20%D8%B3%D8%A7%DB%8C%D9%87%D8%8C%20%D9%BE%D9%84%D8%A7%DA%A9%20%DB%B7%2F%DB%B3%D8%8C%20%DA%A9%D8%AF%20%D9%BE%D8%B3%D8%AA%DB%8C%20%DB%B3%DB%B3%DB%B1%DB%B3%DB%B1%DB%B9%DB%B3%DB%B4%DB%B1%DB%B9" target="_blank" rel="noopener noreferrer">جست‌وجوی نشانی روی نقشه</a></div>
</section><footer v-if="!panelMode"><div class="footer-columns"><div><strong>مدیتوس</strong><p>محصولات توسعه تجهیز صبا</p><small>پوشاک پزشکی و منسوجات بیمارستانی</small><div style="margin-top:16px;display:flex;justify-content:flex-start"><a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=9255274&Code=QRCChsa1ezj9VRoH8pclJaKzjXhv4Vjw'><span v-if="trustFailed">مشاهده نماد اعتماد</span><img v-else loading="lazy" decoding="async" @error="trustFailed=true" referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=9255274&Code=QRCChsa1ezj9VRoH8pclJaKzjXhv4Vjw' alt='نماد اعتماد الکترونیکی' style='cursor:pointer' code='QRCChsa1ezj9VRoH8pclJaKzjXhv4Vjw'></a></div></div><div><h3>خدمات مشتریان</h3><a href="/about">درباره ما</a><a href="/services">خدمات</a><a href="/contact-us">تماس با ما</a><a href="/#buying-guide">پرسش‌های متداول و راهنمای خرید</a><a href="/orders">پیگیری درخواست</a><a href="/cart">سبد خرید</a><div class="footer-marketplaces"><h4>بازارهای آنلاین</h4><div class="footer-market-grid"><a href="https://torob.com/" target="_blank" rel="noopener noreferrer"><img src="/marketplaces/torob.svg" alt="" width="64" height="32" loading="lazy"><span>ترب</span></a><a class="footer-emalls-badge" href="https://emalls.ir/Shop/105259/" target="_blank" rel="noopener"><img v-show="!emallsBadgeLoaded" src="/marketplaces/emalls.svg" alt="" width="64" height="32" loading="lazy"><img v-if="!emallsFailed" ref="emallsBadge" loading="lazy" decoding="async" :class="{'pending-badge':!emallsBadgeLoaded}" class="emalls-official-mark" width="75" height="112" alt="نشان اعتباری ایمالز" referrerpolicy="origin" src="https://service.emalls.ir/neshan?id=105259" @load="syncEmallsBadge" @error="emallsBadgeLoaded=false;emallsFailed=true"><span>ایمالز</span></a><a href="https://www.digikala.com/" target="_blank" rel="noopener noreferrer"><img src="/marketplaces/digikala.svg" alt="" width="64" height="32" loading="lazy"><span>دیجی‌کالا</span></a><a href="https://basalam.com/" target="_blank" rel="noopener noreferrer"><img src="/marketplaces/basalam.svg" alt="" width="64" height="32" loading="lazy"><span>باسلام</span></a></div></div></div><div><h3>محصولات و حساب</h3><a href="/?catalog=all#catalog">کاتالوگ محصولات</a><a href="/#product-viewer" @click="view==='home'&&($event.preventDefault(),go('product-viewer'))">نمای گرافیکی اجزا</a><a href="/account">حساب کاربری</a><a v-if="!customerApp" href="/panel-login">ورود به پنل</a></div></div></footer></main>
<Transition name="toast"><div v-if="feedback" class="cart-toast" role="status"><span>✓ {{feedback}}</span><a href="/cart">مشاهده سبد</a><button type="button" aria-label="بستن پیام" @click="feedback=''">×</button></div></Transition><nav v-if="!panelMode" class="mobile-nav" aria-label="ناوبری فروشگاه"><a href="/" :class="{active:view==='home'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 3l9 7v10H3zM9 20v-6h6v6"/></svg><span>خانه</span></a><button type="button" @click="go('catalog')" :class="{active:view==='product'}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span>محصولات</span></button><a href="/cart" :class="{active:view==='cart'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l3 12h11l2-9H6"/><circle cx="9" cy="21" r="1"/><circle cx="18" cy="21" r="1"/></svg><span>سبد خرید</span><span v-if="qty" class="cart-count">{{qty}}</span></a><a href="/orders" :class="{active:view==='orders'}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg><span>سفارش‌ها</span></a><a :href="user?'/account':'/login'" :class="{active:['account','login'].includes(view)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>حساب من</span></a></nav>
<div v-if="view==='home'&&selected" class="modal-shade" @click.self="selected=null"><section class="detail" role="dialog" aria-modal="true" aria-label="جزئیات کالا"><button class="secondary" @click="selected=null">بستن ×</button><h2>{{selected.name}}</h2><span v-if="isOriginalMeditoos(selected.id)" class="original-brand-mark" aria-label="نشان تجاری مدیتوس"><img src="/meditoos-icon.png" alt="" width="22" height="22" loading="lazy" decoding="async">مدیتوس</span><ProductDiagram :product="selected" prefer-photo/><p>{{selected.group}}</p><p>{{selected.orderable===false?'فقط مشاهده اطلاعات':price(selected)}}</p><div v-if="specs(selected).length" class="product-specifications"><h3>مشخصات محصول</h3><dl><div v-for="s in specs(selected)" :key="s.label"><dt>{{s.label}}</dt><dd>{{s.value}}</dd></div></dl></div><p v-else class="muted">مشخصات تکمیلی این محصول هنوز ثبت نشده است.</p><p v-if="selected.unit" class="muted">واحد عرضه: {{selected.unit}}</p><p v-if="selected.description">{{selected.description}}</p><button v-if="selected.orderable!==false" @click="add(selected);selected=null;go('basket')">افزودن به سبد</button></section></div><div v-if="view==='home'&&showCompare" class="modal-shade" @click.self="showCompare=false"><section class="detail compare-detail" role="dialog" aria-modal="true" aria-label="مقایسه محصولات"><button class="secondary" @click="showCompare=false">بستن ×</button><h2>مقایسه محصولات</h2><div class="compare-grid"><article v-for="p in compared" :key="p.id"><h3>{{p.name}}</h3><p>{{p.group}}</p><dl v-if="specs(p).length" class="compare-specifications"><div v-for="s in specs(p)" :key="s.label"><dt>{{s.label}}</dt><dd>{{s.value}}</dd></div></dl><p v-else class="muted">مشخصات تکمیلی ثبت نشده</p><strong>{{p.orderable===false?'فقط مشاهده':price(p)}}</strong><p><button @click="toggleCompare(p)">حذف</button></p></article></div></section></div></template>
<style scoped>
.store-contact-bar{max-width:1180px;margin:auto;padding:6px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 16px;font-size:13px;color:#164354}.store-contact-bar a{color:#155652;font-weight:700;text-decoration:none}.store-contact-bar bdi{white-space:nowrap;unicode-bidi:isolate;font-weight:800}.store-contact-bar a:focus-visible{outline:2px solid #087e83;outline-offset:3px}@media(max-width:640px){.store-contact-bar{font-size:12px;padding:5px 12px}.store-contact-bar a{padding:5px 0}}

.recovery{margin-block:14px}.recovery summary{color:#075e5b;cursor:pointer;font-weight:700;min-height:44px;line-height:44px}.recovery .page-link{display:block;padding:10px 0}
.store-searchbar input{min-width:0}
header nav a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #16837b;outline-offset:3px}
@media(max-width:640px){.store-searchbar input,form input,form select{font-size:16px}.store-searchbar button,header nav .nav-button,.cart-button{min-height:44px}.store-searchbar form{min-width:0}.search-suggestions{max-height:52dvh;overflow:auto;overscroll-behavior:contain}}

.hospital-purchasing{scroll-margin-top:114px;margin-block:24px;padding:clamp(16px,3vw,30px);border:1px solid #cfe2e4;border-radius:22px;background:#f3faf9;color:#143746}
.hospital-intro{display:grid;grid-template-columns:1fr minmax(200px,auto);align-items:center;gap:18px}
.hospital-intro h2{margin:4px 0 8px;line-height:1.55;font-size:clamp(20px,3vw,30px)}
.hospital-intro p,.hospital-steps p{margin:0;color:#435e69;font-size:14px;line-height:1.8}
.hospital-intro .hospital-kicker{font-weight:750;color:#116663}
.hospital-actions{display:grid;gap:8px;align-content:center}
.hospital-actions a{display:block;text-decoration:none;padding:11px 14px;border:1px solid #0e6564;border-radius:10px;font-weight:700;font-size:14px;text-align:center}
.hospital-actions .hospital-primary{background:#0e6564;color:white}
.hospital-actions .hospital-secondary{color:#0e6564;background:#fff}.hospital-actions bdi{display:block;margin-top:3px}
.hospital-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:17px 0 0;padding:0;list-style:none}
.hospital-steps li{display:flex;align-items:flex-start;gap:10px;background:#fff;border:1px solid #d5e7e8;border-radius:13px;padding:13px}
.hospital-steps li>span{display:grid;place-items:center;min-width:28px;min-height:28px;background:#dcefeb;border-radius:100%;font-weight:700;color:#0c615e}
.hospital-steps h3{margin:0 0 3px;font-size:15px;line-height:1.6}
.hospital-steps a,.hospital-steps .hospital-text-button{display:inline-block;margin-top:6px;color:#0e6564;background:none;text-decoration:underline;padding:4px 0;min-height:36px;font-size:14px}
.hero .hospital-hero-link{display:inline-block;background:#d7f0ed;color:#12383e;border-radius:10px;font-weight:750;padding:10px 12px;text-decoration:none}
@media(max-width:760px){.hospital-intro,.hospital-steps{grid-template-columns:1fr}.hospital-purchasing{scroll-margin-top:96px}}

.garment-gallery .garment-editorial{margin-bottom:14px;position:relative;background:#eef5f5}
.garment-gallery .garment-editorial img{aspect-ratio:3/2;object-fit:cover;max-height:420px;object-position:center 45%}
.garment-gallery .garment-editorial figcaption{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;text-align:right}
.garment-gallery .garment-editorial small{font-size:12px;font-weight:400;color:#45616c}

.garment-gallery{margin-block:28px;padding:clamp(14px,3vw,26px);border:1px solid #d5e7e8;border-radius:20px;background:#f7fbfb;color:#153a48}
.garment-gallery h2{margin:0 0 6px;font-size:clamp(19px,2.6vw,25px)}
.garment-gallery p{margin:0 0 14px;font-size:14px;line-height:1.75;color:#405b66}
.garment-gallery-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(8px,2vw,16px)}
.garment-gallery figure{min-width:0;margin:0;overflow:hidden;border:1px solid #d5e7e8;border-radius:14px;background:#fff}
.garment-gallery img{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:contain;background:#e9f1ef}
.garment-gallery figcaption{padding:9px 5px;text-align:center;font-size:14px;font-weight:700}

.store-searchbar{display:flex;align-items:center;gap:14px;max-width:1180px;margin:auto;padding:0 12px 12px}.store-searchbar form{flex:1;display:flex;align-items:center;gap:9px;background:#eef5f5;border:1px solid #d5e5e7;padding:6px 10px;border-radius:12px;color:#52717c}.store-searchbar input{flex:1;min-width:0;background:transparent;border:0;outline:none;font:inherit;color:#183e4d}.store-searchbar form:focus-within{outline:2px solid #087e83}.store-searchbar a{font-size:12px;white-space:nowrap}.store-searchbar button{font-size:12px;padding:8px 14px}.product-more{font-size:12px;color:#175c64}.product-page{padding:clamp(12px,3vw,28px);background:white;border:1px solid #dce8e9;border-radius:20px}.crumbs{font-size:12px;color:#526e79;margin-bottom:16px;display:flex;flex-wrap:wrap;gap:5px}.product-page-layout{display:grid;grid-template-columns:1.2fr 1fr;gap:24px;align-items:start}.product-purchase{display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px;background:#f7fafb;border:1px solid #dfebed;border-radius:16px}.product-purchase h1{font-size:clamp(22px,3vw,32px);line-height:1.5;margin:0}.product-price{font-size:20px;font-weight:700;color:#175c64}.product-facts{margin:0}.product-facts div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #dce8e9}.product-facts dt{color:#526e79}.product-facts dd{margin:0;text-align:left}.product-quantity{display:flex;align-items:center;gap:12px}.product-quantity input{width:90px;min-height:44px}.detail-qty-control{gap:6px;max-width:100%}.detail-qty-control button{min-width:44px;min-height:44px;font-size:1.15rem;line-height:1;padding:8px}.detail-qty-control input{width:76px;text-align:center;appearance:textfield}.detail-qty-control input::-webkit-inner-spin-button,.detail-qty-control input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}@media(max-width:480px){.product-quantity{flex-wrap:wrap}.detail-qty-control input{width:66px}}.purchase-action{min-height:48px;font-weight:bold}.related-products{margin-top:24px}.related-products a{text-decoration:none}.b2b-banner{display:grid;grid-template-columns:1.3fr .7fr;align-items:center;gap:20px;border-radius:20px;padding:clamp(20px,4vw,36px);background:linear-gradient(115deg,#113e4f,#197b79);color:white}.b2b-banner a{color:white}.b2b-art{background:#e8f4f4;border-radius:18px;padding:12px}.b2b-art :deep(svg){height:160px!important}.footer-columns{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:24px;text-align:right}.footer-columns>div{display:flex;flex-direction:column;gap:8px}.footer-columns h3{margin:0;font-size:14px}.footer-columns a{font-size:13px}.footer-columns p{margin:0}@media(max-width:700px){.store-searchbar>a{display:none}.product-page-layout,.b2b-banner{grid-template-columns:1fr}.footer-columns{grid-template-columns:1fr 1fr;gap:18px}.footer-columns>div:first-child{grid-column:1/-1}}

.hero.editorial{grid-template-columns:1.05fr 1fr;gap:clamp(18px,4vw,48px);background:radial-gradient(ellipse at 15% 20%,#2d8d91 0%,#104e62 38%,#102d44 100%);padding:clamp(22px,4vw,48px)}.hero-showcase{position:relative;min-width:0;display:grid;gap:8px;background:linear-gradient(145deg,#f7fcfc,#d8ebef);border:1px solid #ffffff80;border-radius:24px;padding:clamp(12px,2vw,22px);color:#163d50;box-shadow:0 20px 50px #082b423b}.hero-visual-label{font-size:12px;font-weight:700;color:#346773}.hero-showcase :deep(.pv-mini .pv-art svg){height:clamp(120px,22vw,240px);max-height:240px}.hero-visual-caption{display:flex;flex-direction:column;gap:4px}.hero-visual-caption small{color:#52717c}.hero-visual-button{justify-self:start;background:#155665;color:white;border:0;border-radius:10px;padding:10px 14px;font:inherit}.visual-collections{padding:clamp(12px,2vw,24px);background:#fff;border:1px solid #deeaec;border-radius:18px}.visual-collection-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.visual-collection{display:flex;flex-direction:column;gap:8px;text-align:right;align-items:stretch;min-width:0;padding:12px;background:linear-gradient(155deg,#f0f8f8,#fff);border:1px solid #d8e6e9;border-radius:16px;color:#174454;font:inherit;transition:transform .2s,box-shadow .2s;white-space:normal}.visual-collection:hover,.visual-collection:focus-visible{transform:translateY(-3px);box-shadow:0 8px 22px #193c5015}.visual-collection small{font-size:11px;color:#526e79}.visual-collection :deep(.pv-mini .pv-art svg){height:120px}.goods-card{transition:box-shadow .2s,transform .2s}.goods-card:hover{box-shadow:0 8px 25px #193c5015}.product-art{background:linear-gradient(145deg,#f6fbfb,#e1eff1)!important}
@media(max-width:700px){.hero.editorial{grid-template-columns:1fr}.visual-collection-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.visual-collection{padding:8px}.hero-showcase :deep(.pv-mini .pv-art svg){height:145px}.visual-collection :deep(.pv-mini .pv-art svg){height:95px}}@media(prefers-reduced-motion:reduce){.visual-collection,.goods-card{transition:none}}

.visual-catalog{background:#fff;border:1px solid #dce8e9;border-radius:16px;padding:clamp(12px,3vw,24px)}.visual-select{display:grid;gap:4px;min-width:min(100%,250px);max-width:100%;font-size:13px;color:#526b76}.visual-select select{width:100%;max-width:100%;min-height:42px;font:inherit}.product-art :deep(.pv){max-width:100%;min-width:0}

.brand{font-size:27px;font-weight:800;margin-inline-end:auto;line-height:1.4}.brand small{display:block;font-size:10px;font-weight:400}.nav-button{background:transparent;color:var(--ink);padding:8px;font-size:14px}.nav-button:hover{background:#e5f2f1;color:var(--brand)}.hero-button{background:white;color:var(--brand);font-weight:bold}.hero-button:hover{background:#efffff;color:var(--brand)}.benefits{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.benefits div{background:white;border:1px solid var(--line);border-radius:14px;padding:14px;text-align:center;font-weight:700}.benefits small{display:block;font-weight:400;font-size:11px}.section-title{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}.categories{display:flex;gap:8px;overflow:auto;padding:12px 0}.chip{white-space:nowrap;background:#eaf1f3;color:var(--ink);border-radius:24px;padding:8px 14px;font-size:12px}.chip.chosen{background:var(--brand);color:white}.goods-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.goods-card{padding:0;overflow:hidden;margin:0;display:flex;flex-direction:column}.product-art{min-height:130px;border-radius:0;background:#e4f0f0;color:#608c8a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px}.product-art span{font-size:42px;line-height:1.4}.product-art small{color:#608c8a}.product-art:hover{background:#d6e8e8;color:#075b58;transform:none}.goods-body{padding:13px;flex:1;display:flex;flex-direction:column;gap:9px}.goods-body h3{margin:0;min-height:48px}.product-name{background:none;color:var(--ink);font-weight:700;padding:0;text-align:right;font-size:14px}.product-name:hover{background:none;color:var(--brand);transform:none}.goods-body strong{color:var(--brand);margin-top:auto;font-size:14px}.add{font-size:12px;padding:10px 8px}#catalog,#account,#basket{scroll-margin-top:100px}.account{margin-top:20px}footer{padding:20px 10px;color:var(--muted)}.modal-shade{position:fixed;inset:0;background:#123047a0;display:grid;place-items:center;z-index:20;padding:16px}.detail{width:min(440px,100%);margin:0;max-height:90vh;overflow:auto}.mobile-nav{display:none}@media(max-width:900px){.goods-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:600px){main{padding-bottom:75px}nav .nav-button{display:none}nav>a:not(.brand){display:none}.brand{font-size:22px}.cart-button{font-size:12px;padding:10px}.benefits{gap:5px}.benefits div{padding:8px 4px;font-size:11px}.benefits small{font-size:10px}.goods-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.goods-body{padding:9px}.product-art{min-height:95px}.product-art span{font-size:30px}.product-art small{font-size:10px}.product-name{font-size:12px}.section-title input{width:100%}.mobile-nav{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--line);display:flex;justify-content:space-around;z-index:6;padding:8px;align-items:center}.mobile-nav button,.mobile-nav a{background:transparent;color:var(--brand);font-size:12px;padding:8px}}

.editorial{display:grid;grid-template-columns:1.55fr .65fr;align-items:center;gap:24px;padding:35px;background:linear-gradient(125deg,#102c45,#0b666b);color:white;border-radius:22px;overflow:hidden}.editorial h1{font-size:clamp(25px,4vw,47px);line-height:1.5;margin:12px 0}.editorial p{color:#e2eef1}.hero-actions,.catalog-switch,.catalog-controls,.card-actions,.card-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.outline-hero{background:transparent;color:white;border:1px solid #b6dce0}.hero-brand{display:grid;justify-items:center;gap:8px;font-size:22px;font-weight:bold}.hero-brand img{width:min(180px,100%);border-radius:34px}.catalog-switch{margin:12px 0}.catalog-switch button{background:#e8f1f2;color:#234a52;border:1px solid #d5e5e7}.catalog-switch button.active{background:#087d79;color:white}.catalog-controls{justify-content:space-between;margin:12px 0}.catalog-controls select{font:inherit;padding:8px;border:1px solid #d7e4e6;border-radius:8px;background:white}.card-top{justify-content:space-between;flex-wrap:nowrap}.favorite{background:transparent;color:#087d79;font-size:24px;padding:2px 6px}.product-art img{height:74px;width:74px;object-fit:contain;opacity:.8;border-radius:16px}.product-art small{font-size:11px}.card-actions{gap:6px;justify-content:space-between}.card-actions button{font-size:12px}.more{display:flex;justify-content:center;margin:20px 0}.label-card{padding:12px;background:#f0f7f6;border:1px solid #d4e4e4;border-radius:12px}.label-card img{width:50px;vertical-align:middle}.compare-detail{width:min(900px,95vw);max-height:85vh;overflow:auto}.compare-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.compare-grid article{padding:12px;background:#f2f6f7;border-radius:10px}.compare-grid h3{font-size:14px}.brand img{vertical-align:middle;border-radius:9px}@media(max-width:600px){.editorial{grid-template-columns:1fr;padding:20px}.hero-brand{display:none}.catalog-controls{gap:8px}.catalog-switch button{flex:1;font-size:12px}.compare-grid{grid-template-columns:1fr}.card-actions{flex-wrap:wrap}.card-actions button{flex:1}.product-art img{height:56px;width:56px}}
.product-specifications dl,.compare-specifications{margin:8px 0}.product-specifications dl>div,.compare-specifications>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:10px;padding:8px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.product-specifications dt,.compare-specifications dt{font-weight:600}.product-specifications dd,.compare-specifications dd{margin:0}.goods-body small{overflow-wrap:anywhere}@media(max-width:480px){.product-specifications dl>div,.compare-specifications>div{gap:6px;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}}.product-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:10px 0 16px}.product-filters label{display:grid;gap:4px;min-width:110px;font-size:12px}.product-filters select{max-width:210px;width:100%;min-width:0}.product-filters .price-filter{display:flex;align-items:center;gap:6px;min-width:0}.price-filter input{width:auto}.basket-line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--line)}.basket-line>div:first-child{flex:1;min-width:140px}.basket-line small{display:block;margin-top:5px}.qty-control{display:flex;align-items:center;gap:4px}.qty-control input{width:64px;text-align:center}.basket-summary{padding:14px;background:#edf5f5;border-radius:12px;margin:12px 0}.basket-alert{color:#a63622}.customer-order,.guide-grid details{padding:12px;border:1px solid var(--line);border-radius:10px;margin:8px 0;overflow-wrap:anywhere}.customer-order summary,.guide-grid summary{cursor:pointer;font-weight:600}.customer-order summary small{margin-inline-start:10px}.guide-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}@media(max-width:600px){.product-filters label{flex:1;min-width:120px}.product-filters select{max-width:none}.guide-grid{grid-template-columns:1fr}.qty-control input{width:58px}.basket-line{gap:7px}}.standalone-panel{margin:24px auto;max-width:980px;min-height:260px}.standalone-login{max-width:460px;margin:40px auto;padding:24px}.standalone-login form{display:grid;gap:12px}.standalone-login input{width:100%;box-sizing:border-box}.account-links{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}.page-link{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;padding:10px 14px;border:1px solid var(--line);border-radius:10px;font-weight:600}.mobile-nav a{text-decoration:none}.standalone-panel .page-link{margin-block:8px}@media(max-width:600px){.standalone-login{margin:20px auto;padding:16px}.standalone-panel{margin:12px auto}}
.store-searchbar form{position:relative}.search-suggestions{position:absolute;top:calc(100% + 6px);inset-inline:0;z-index:30;background:white;border:1px solid #d6e5e9;border-radius:12px;padding:10px;box-shadow:0 12px 30px #102e4825;max-height:65vh;overflow:auto;text-align:right}.search-suggestions>a{display:flex;align-items:center;gap:12px;padding:8px;color:#234957;text-decoration:none;border-bottom:1px solid #edf2f4}.search-suggestions>a:hover,.search-suggestions>a:focus-visible{background:#edf5f5}.search-suggestions a>span:nth-child(2){flex:1;min-width:0;white-space:normal}.search-suggestions small{display:block;color:#56727c}.search-suggestions :deep(.pv-mini){width:66px;flex-shrink:0}.search-suggestions :deep(.pv-mini .pv-art svg){height:48px}.suggest-all{width:100%;margin-top:8px}.hero-detail-link{color:white;border-bottom:1px solid #a3d8d8;padding:8px 0}.hero-pager{display:flex;justify-content:center;align-items:center;gap:9px;direction:ltr}.hero-pager button{border:1px solid #bed4d9;background:#fff;color:#245465;border-radius:50%;width:30px;height:30px;padding:0;font-size:20px;line-height:1}.hero-pager .hero-dot{width:9px;height:9px;border:0;background:#b3cbd2;transition:width .2s}.hero-pager .hero-dot[aria-pressed=true]{width:24px;border-radius:10px;background:#087d79}.featured-shelf{background:linear-gradient(125deg,#113e4f,#176e73);border-radius:20px;padding:clamp(14px,3vw,26px);color:white}.featured-shelf .section-title small{color:#d0e7e8}.shelf-all{background:white;color:#175c64;border-radius:9px}.shelf-track{display:flex;gap:12px;overflow-x:auto;padding:8px 1px 14px;scroll-snap-type:x proximity;overscroll-behavior-x:contain}.shelf-item,.recent-tile{min-width:175px;width:175px;flex:0 0 175px;scroll-snap-align:start;background:#fff;color:#173c4c;border:1px solid #dce8e9;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:9px;text-decoration:none}.shelf-item a{text-decoration:none;color:#173c4c;display:grid;gap:8px}.shelf-item strong,.recent-tile strong{font-size:13px;min-height:44px;line-height:1.75}.shelf-item small{color:#56727c}.shelf-item button{margin-top:auto;font-size:12px}.shelf-item :deep(.pv-mini .pv-art svg),.recent-tile :deep(.pv-mini .pv-art svg){height:110px}.recent-shelf{border:1px solid #dce8e9;border-radius:18px;padding:16px;background:#fff}.cart-toast{position:fixed;bottom:24px;inset-inline-end:20px;z-index:40;display:flex;align-items:center;gap:12px;padding:12px 16px;max-width:calc(100% - 40px);border-radius:12px;background:#164f5b;color:white;box-shadow:0 8px 28px #102e4840;font-size:13px}.cart-toast a{color:white;white-space:nowrap;text-decoration:underline}.cart-toast button{background:transparent;color:white;padding:2px 6px;font-size:20px}.toast-enter-active,.toast-leave-active{transition:opacity .2s,transform .2s}.toast-enter-from,.toast-leave-to{opacity:0;transform:translateY(12px)}@media(max-width:600px){.cart-toast{bottom:68px;inset-inline:8px;max-width:none;gap:6px;padding:10px;font-size:12px}.cart-toast span{flex:1}.shelf-item,.recent-tile{min-width:140px;width:140px;flex-basis:140px}.search-suggestions{max-height:50vh}.search-suggestions>a{font-size:12px}.featured-shelf h2{font-size:18px}}@media(prefers-reduced-motion:reduce){.toast-enter-active,.toast-leave-active,.hero-pager .hero-dot{transition:none}}

/* All footer destinations share the same link treatment. */
.footer-columns:has(.footer-apps){grid-template-columns:1.2fr 1fr 1fr 1.1fr}
.footer-columns a,.footer-columns .footer-app-link{display:block;width:fit-content;max-width:100%;color:inherit;text-decoration:none;font:inherit;font-size:13px;font-weight:400;line-height:1.85;text-align:right;overflow-wrap:anywhere;background:transparent;border:0;padding:0;margin:0;box-shadow:none;border-radius:0}
.footer-columns .footer-app-link small{font-size:11px;color:inherit}
.footer-columns a:hover,.footer-columns .footer-app-link:hover{color:#087b75;text-decoration:none;background:transparent}
.footer-columns a:focus-visible,.footer-columns .footer-app-link:focus-visible{outline:2px solid #087b75;outline-offset:3px}
@media(max-width:850px){.footer-columns:has(.footer-apps){grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}}
@media(max-width:700px){.footer-columns:has(.footer-apps)>div:first-child{grid-column:1/-1}.footer-columns .footer-apps{grid-column:1/-1;border-top:1px solid var(--line,#dbe6e7);padding-top:14px}}

@media(max-width:700px){
footer{padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.mobile-nav{display:flex;position:fixed;inset:auto 0 0;z-index:16;background:white;border-top:1px solid #dce5eb;box-shadow:0 -4px 20px #123d4c12;padding:7px 5px calc(7px + env(safe-area-inset-bottom,0px));gap:3px}
.mobile-nav>a,.mobile-nav>button{display:flex!important;position:relative;align-items:center;justify-content:center;flex-direction:column;flex:1;min-width:0;gap:4px;min-height:60px;background:white;color:#42616b;border:0;border-radius:12px;padding:5px 2px;font:inherit;font-size:11px;font-weight:600;line-height:1.5;text-decoration:none}
.mobile-nav svg{display:block;width:26px;height:26px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.mobile-nav>.active{background:#e2f3f1;color:#087e83}
.mobile-nav .cart-count{position:absolute;top:3px;right:calc(50% - 23px);border:2px solid white;color:white;background:#087e83;border-radius:15px;min-width:18px;height:18px;font-size:10px;line-height:14px;padding:0 3px}
.cart-toast{bottom:calc(85px + env(safe-area-inset-bottom,0px))}
}
.footer-marketplaces{margin-top:14px;min-width:0}.footer-marketplaces h4{font-size:13px;margin:0 0 8px}.footer-market-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.footer-market-grid a{display:flex!important;align-items:center;justify-content:center;text-align:center;border:1px solid currentColor;border-radius:8px;padding:7px 3px;font-size:12px;min-width:0;overflow-wrap:anywhere;line-height:1.5}.footer-market-grid a:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.footer-market-grid a{flex-direction:column;background:#fff;color:#17364a}.footer-market-grid img{width:100%;max-width:64px;height:32px;object-fit:contain;display:block}
.footer-market-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.footer-market-grid a{padding:5px 1px;font-size:10px;white-space:nowrap}.footer-market-grid img{max-width:48px;height:26px}.footer-market-grid span{font-size:clamp(8px,1vw,10px)}
.footer-market-grid .footer-emalls-badge .pending-badge{position:absolute;opacity:0;pointer-events:none}
.footer-market-grid .footer-emalls-badge .emalls-official-mark{width:100%;max-width:75px;height:auto;aspect-ratio:75/112;margin-block:3px}
.catalog-price,.product-price,.basket-total strong{font-variant-numeric:tabular-nums;color:#075d55}
.catalog-price{align-self:flex-start;padding:.18rem .55rem;background:#eaf7f4;border-radius:.55rem}
.basket-total{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.35rem 1rem;border-bottom:1px solid #cfe4df;padding-bottom:.55rem}
.basket-total strong{font-size:clamp(1.1rem,3vw,1.5rem)}
.footer-contact-info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;max-width:1180px;margin:32px auto 22px;padding:clamp(16px,3vw,26px);border:1px solid #cfe4e5;border-radius:20px;background:linear-gradient(145deg,#ecf7f6 0%,#f8fbfd 78%);text-align:start;color:#14384b;scroll-margin-top:120px}.contact-section-heading{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:14px}.contact-kicker{display:inline-block;font-size:12px;font-weight:700;color:#116663}.contact-section-heading h2{margin:2px 0;font-size:clamp(21px,4vw,27px);line-height:1.45}.contact-section-heading p,.contact-map-card>p{margin:2px 0 0;color:#426477;font-size:13px}.contact-header-icon{display:grid;place-items:center;flex:0 0 45px;height:45px;border-radius:14px;background:#d7eded;color:#126560}.footer-contact-info svg,.hero-contact-link svg{width:19px;height:19px;flex-shrink:0}.contact-card{min-width:0;background:#fff;border:1px solid #dce8ed;border-radius:15px;padding:16px;box-shadow:0 3px 12px #1639440a}.contact-card h3{display:flex;align-items:center;gap:7px;margin:0 0 8px;font-size:15px;color:#164354}.contact-card address{font-style:normal;margin-block:10px 0;line-height:1.9;font-size:13px;color:#38586b}.contact-card>a:not(.contact-phone):not(.contact-form-link){display:block;width:fit-content;margin-block:8px 0;color:#165c64;font-size:13px;text-decoration:underline;text-underline-offset:3px}.contact-phone,.contact-form-link{display:inline-flex;gap:6px;min-height:44px;align-items:center;justify-content:center;padding:5px 11px;margin:4px 0 0 5px;border-radius:9px;text-decoration:none}.contact-phone{background:#105e62;color:#fff;font-size:16px;font-weight:700}.contact-form-link{background:#edf6f6;color:#124c57;font-size:13px}.footer-contact-info a:focus-visible,.hero-contact-link:focus-visible,.footer-map-button:focus-visible{outline:2px solid #12797a;outline-offset:3px}.hero-actions .hero-contact-link{display:inline-flex;gap:6px;align-items:center;min-height:44px;padding:7px 12px;border:1px solid #ffffff96;border-radius:9px;color:#fff;background:#ffffff16;text-decoration:none}.footer-map-loc{height:170px;border-radius:10px;overflow:hidden;background:#e8eff0}.footer-map-button{font-size:13px;min-height:44px;margin-block:8px 2px}@media(max-width:620px){.footer-contact-info{grid-template-columns:1fr;gap:10px;margin-block:20px 14px;padding:14px;border-radius:16px;scroll-margin-top:92px}.contact-card{padding:12px}.contact-header-icon{flex-basis:38px;height:38px}}

.detail-order-box{display:grid;gap:.55rem;width:100%;min-width:0;margin:.8rem 0}.product-order-mode{display:flex;flex-wrap:wrap;gap:.5rem}.product-order-mode button{flex:1 1 9rem;min-height:44px;white-space:normal}.product-order-mode button[aria-pressed=true]{border:2px solid #08786d;background:#e4f3ef;color:#075b59}.product-order-mode button:disabled{opacity:.55}.pack-order-total{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.45rem;background:#edf8f3;padding:.7rem;border-radius:8px;font-size:.95rem;line-height:1.75}.pack-order-total span{font-weight:600}.product-price small{font-size:.85rem;font-weight:400}
.panel-login-brand{text-align:center;margin:0 0 12px}.panel-login-links{display:grid;gap:12px;border-top:1px solid #d5e5e8;margin-top:18px;padding-top:16px;text-align:center}.panel-login-links a{color:#087b75}
</style>


<style scoped>
.product-label-reference{display:flex;align-items:flex-start;gap:1rem;flex-wrap:wrap;margin:1.75rem 0;padding:1rem;border:1px solid #dce5eb;border-radius:12px}.product-label-reference img{display:block;width:min(100%,180px);height:auto;border-radius:8px}.product-label-reference figcaption{display:grid;gap:.45rem;max-width:28rem;line-height:1.7}.product-label-reference small{color:#405164}
</style>

<style scoped>
/* Storefront-only presentation refinement. No shared or dashboard styles. */
header{padding:9px clamp(12px,4vw,48px) 2px;background:#fff;box-shadow:0 6px 26px #153d4b0d}
header>.store-contact-bar{padding:4px 0 8px;font-size:12px;border-bottom:1px solid #e8eff1}
header>.store-contact-bar a{font-weight:600;color:#28576a}
header>nav{min-height:64px;gap:clamp(10px,2vw,24px);padding:8px 0}
header>nav .brand{display:flex;align-items:center;gap:10px;line-height:1.35;color:#123b4d;font-size:25px;text-decoration:none}
header>nav .brand img{width:44px;height:44px;border-radius:12px;flex-shrink:0}
.brand-wordmark{display:flex;flex-direction:column;gap:3px}
.brand-wordmark small{font-size:11px;color:#52717b;line-height:1.5}
header>nav .nav-button{font-weight:600;border-radius:9px}
header>nav .cart-button{border:1px solid #cfe7e5;background:#edf8f7;color:#08635f;font-weight:700;min-height:44px;padding:8px 14px;white-space:nowrap;box-shadow:none}
header>nav .cart-button:hover{background:#dff3f1;text-decoration:none}
header>.store-searchbar{padding:2px 0 10px;gap:clamp(9px,1.4vw,17px)}
.store-searchbar form{background:#f0f6f7;border:1px solid #e0eaed;border-radius:13px;padding:5px 8px 5px 10px;min-height:49px}
.store-searchbar form input{padding:6px 0;line-height:1.6}
.store-searchbar form button{min-height:36px;border-radius:9px;padding:5px 13px;background:#087d79;font-weight:650}
.store-searchbar>a{font-weight:600;color:#365b69}
.storefront-home{padding-top:18px}
.storefront-home>section{margin-block:22px;border-color:#e0e9ec;box-shadow:0 8px 28px #152f4106}


.storefront-home>.hero.editorial{position:relative;display:grid;grid-template-columns:1.05fr minmax(0,.95fr);align-items:center;gap:clamp(22px,4.5vw,56px);padding:clamp(24px,4vw,48px);min-height:380px;margin-top:12px;background:radial-gradient(ellipse at 2% 12%,#1c7981 0%,transparent 62%),linear-gradient(130deg,#102c45,#075f64);border:1px solid #1b6571;border-radius:28px;box-shadow:0 14px 36px #103d4a20}
.hero.editorial>div:first-child{min-width:0}
.hero.editorial>div:first-child>small{display:inline-block;background:#ffffff14;border:1px solid #b2e3e03b;border-radius:999px;padding:6px 13px;color:#d4fcf5;font-size:11px;font-weight:700;letter-spacing:.065em;line-height:1.6}
.hero.editorial h1{font-size:clamp(28px,4vw,46px);line-height:1.48;margin:16px 0 12px;font-weight:800;text-wrap:balance}
.hero.editorial>div:first-child>p{margin:0 0 20px;max-width:43rem;line-height:1.95;color:#e4f4f7;font-size:clamp(14px,1.4vw,16px)}
.hero-actions{gap:9px;align-items:stretch}
.hero-actions .hero-button,.hero-actions .hospital-hero-link,.hero-actions .hero-detail-link,.hero-actions .hero-contact-link{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:9px 14px;font-size:13px;line-height:1.65;text-decoration:none;border-radius:11px;font-weight:700}
.hero-actions .hero-button{background:#fff;color:#0b5e5e;border:1px solid #fff;box-shadow:0 5px 16px #042c3630}
.hero-actions .hero-button:hover{background:#e5f7f4;color:#075452}
.hero-actions .hospital-hero-link{background:#d8f1ee;color:#123e47;border:1px solid #d8f1ee}
.hero-actions .hero-detail-link,.hero-actions .hero-contact-link{background:#ffffff10;color:#fff;border:1px solid #cde9e888}
.hero-actions .hero-detail-link:hover,.hero-actions .hero-contact-link:hover{background:#ffffff24;text-decoration:none}
.hero-showcase{isolation:isolate;align-content:center;gap:10px;padding:16px 22px;background:radial-gradient(ellipse at 50% 40%,#fff 0%,#edf6f6 70%,#dfedee 100%);border-radius:24px;border:1px solid #ffffffa9;box-shadow:0 16px 44px #062d3c35}
.hero-showcase .hero-visual-label{justify-self:start;padding:4px 10px;background:#fff;border:1px solid #dae9e8;border-radius:8px;font-size:11px;color:#285b64;line-height:1.65}
.hero-showcase .hero-visual-caption{padding-block:3px;border-top:1px solid #ccdedf}
.hero-showcase .hero-visual-caption strong{font-size:16px;line-height:1.65;color:#123b4b}
.hero-showcase .hero-visual-caption small{font-size:12px;color:#496b76;letter-spacing:normal}
.hero-showcase .hero-visual-button{padding:8px 13px;min-height:42px;border-radius:10px;font-size:13px;font-weight:650;background:#126364}
.hero-showcase .hero-pager{gap:5px;min-height:42px}
.hero-showcase .hero-pager button{min-width:42px;width:42px;height:42px;padding:0;border-radius:11px}
.hero-showcase .hero-pager .hero-dot{position:relative;width:24px;min-width:24px;height:42px;background:transparent;border:0;box-shadow:none}
.hero-showcase .hero-pager .hero-dot[aria-pressed=true]{width:34px;min-width:34px;background:transparent}
.hero-showcase .hero-pager .hero-dot::after{content:'';position:absolute;inset:auto 50% 50% auto;transform:translate(50%,50%);width:9px;height:9px;background:#b1c9cc;border-radius:999px;pointer-events:none}
.hero-showcase .hero-pager .hero-dot[aria-pressed=true]::after{width:23px;background:#087d79}
.storefront-home .benefits{gap:12px;margin:2px 0 24px}
.storefront-home .benefits>div{display:flex;align-items:center;gap:11px;text-align:start;padding:12px 15px;border:1px solid #dce8e9;box-shadow:0 3px 14px #143d4c07;border-radius:14px;min-width:0;font-size:14px}
.benefit-icon{flex:0 0 40px;display:grid;place-items:center;width:40px;height:40px;background:#e6f4f2;color:#176966;border-radius:11px}
.benefit-icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.benefit-copy{min-width:0;line-height:1.65}
.benefit-copy small{margin-top:3px;font-size:11px}
.storefront-home .section-title{gap:12px;margin-bottom:12px;align-items:center}
.storefront-home .section-title h2{margin:3px 0 0;font-size:clamp(20px,2.4vw,26px);font-weight:800;line-height:1.5;color:#173c4c}
.storefront-home .section-title>div>small{color:#176965;font-weight:600;font-size:12px}
.storefront-home .visual-collections{padding:clamp(16px,2.4vw,24px);border-radius:22px}
.visual-collection-grid{gap:clamp(8px,1.5vw,14px)}
.visual-collection{background:#f7fbfb;border:1px solid #dae9e8;border-radius:16px;padding:12px;gap:5px;min-height:0}
.visual-collection strong{font-size:15px;line-height:1.6}
.visual-collection small{font-size:11px;line-height:1.7}
.visual-collection:hover,.visual-collection:focus-visible{background:#fff;border-color:#98c9c4;box-shadow:0 8px 22px #193c5015}
.storefront-home .hospital-purchasing{background:#f5faf9;border-color:#dbeae7;border-radius:22px}
.hospital-steps li{border-radius:14px;box-shadow:0 3px 12px #16394407}
.storefront-home .garment-gallery{border-radius:22px;background:#fff}
.garment-gallery figure{border-radius:16px;box-shadow:0 3px 12px #1639440b}
.storefront-home .featured-shelf{background:linear-gradient(135deg,#102f45,#11666b);border:1px solid #266f75;border-radius:24px;padding:clamp(16px,2.6vw,28px)}
.storefront-home .featured-shelf .section-title h2{color:#fff}
.storefront-home .featured-shelf .section-title small{color:#d2f3ef}
.shelf-item,.recent-tile{border-radius:14px;padding:11px;margin:0;gap:8px;box-shadow:0 4px 16px #132f4111;min-width:184px;width:184px;flex-basis:184px}
.shelf-item strong,.recent-tile strong{font-size:13px;font-weight:750;line-height:1.7}
.shelf-item small{font-size:13px;font-weight:700;color:#0a665f}
.shelf-item button{min-height:42px;font-weight:650}
.storefront-home #catalog{border-radius:22px;padding:clamp(14px,2.8vw,28px)}
#catalog .section-title input{min-height:45px;border-color:#cfe1e4;background:#f8fbfc}
#catalog .catalog-controls{padding:10px 0;border-top:1px solid #e7eef0;border-bottom:1px solid #e7eef0;gap:8px}
#catalog .catalog-controls select,#catalog .product-filters select{border:1px solid #d3e2e4;background:#fbfdfd;border-radius:9px;min-height:40px}
#catalog .categories{scrollbar-width:thin;padding-block:12px}
#catalog .chip{background:#eff6f6;color:#28505d;border:1px solid #e1ecec;min-height:40px;font-weight:600}
#catalog .chip.chosen,#catalog .chip[aria-pressed=true]{background:#087d79;color:#fff;border-color:#087d79}
#catalog .product-filters label{color:#315667;font-weight:600}
#catalog .product-filters button{min-height:40px}
#catalog .goods-grid{gap:clamp(10px,1.5vw,18px)}
#catalog .goods-card{min-width:0;border:1px solid #dce8e8;background:#fff;border-radius:18px;box-shadow:0 3px 14px #193c5008}
#catalog .goods-card:hover,#catalog .goods-card:focus-within{border-color:#9fcfc8;box-shadow:0 9px 24px #193c5014}
#catalog .product-art{margin:7px;min-height:165px;border-radius:13px;background:radial-gradient(ellipse at 50% 38%,#fff 0%,#f0f7f7 65%,#e4f1f0 100%)!important;width:calc(100% - 14px);padding:8px}
#catalog .product-art :deep(.pv-mini .catalog-product-photo){height:144px;width:100%;max-width:100%;object-fit:contain;opacity:1;border-radius:10px}
#catalog .product-art :deep(.pv-mini .pv-pack){max-width:172px;width:100%}
#catalog .product-art :deep(.pv-mini .pv-art svg){height:134px;max-width:100%;width:100%}
#catalog .goods-body{padding:11px 13px 15px;gap:8px}
#catalog .card-top>small{padding:3px 7px;border-radius:7px;background:#eef5f5;color:#446977;font-size:11px;line-height:1.65;overflow-wrap:anywhere;min-width:0}
#catalog .favorite{flex-shrink:0;padding:0 7px;min-width:38px;min-height:38px;line-height:1;color:#087d79;background:#f0f8f6;border:1px solid #dfeeea;border-radius:11px;font-size:23px}
#catalog .favorite[aria-pressed=true]{color:#a73555;background:#fff0f3;border-color:#efd3dd}
#catalog .goods-body h3{margin:0;min-height:44px;line-height:1.6}
#catalog .goods-body h3 a{font-size:15px;font-weight:750;line-height:1.65;color:#173849;text-decoration:none}
#catalog .goods-body h3 a:hover{color:#087d79;text-decoration:underline}
#catalog .goods-body>small{font-size:11px;color:#4d6c78;line-height:1.6}
#catalog .catalog-price{display:block;width:100%;align-self:stretch;margin-top:auto;padding:7px 10px;border:1px solid #dceee9;background:#f0f8f5;border-radius:9px;color:#075d55;font-size:14px;line-height:1.6}
#catalog .card-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}
#catalog .card-actions a,#catalog .card-actions button{line-height:1.6;min-height:42px;padding:6px 7px;text-align:center;justify-content:center;display:inline-flex;align-items:center;font-size:12px;font-weight:700;white-space:normal;overflow-wrap:anywhere;border-radius:9px}
#catalog .card-actions .product-more{grid-column:1/-1;background:#f4f8fa;border:1px solid #dce9ec;color:#22596b;text-decoration:none}
#catalog .card-actions .product-more:hover{background:#e6f2f4}
#catalog .card-actions .add{background:#087d79;color:white}
.product-page{border-radius:24px;box-shadow:0 8px 28px #152f4108}
.product-purchase{border-radius:18px;background:#f8fbfb;border-color:#dce9e9}
.product-purchase .product-price{padding:9px 14px;background:#eaf7f4;border-radius:11px;width:fit-content;max-width:100%;font-size:clamp(18px,2.8vw,23px)}
.product-purchase .purchase-action{border-radius:13px}
@media(max-width:850px){
  header>.store-searchbar>a{display:none}
}
@media(max-width:760px){
  .storefront-home>.hero.editorial{grid-template-columns:minmax(0,1fr);gap:20px;padding:22px;min-height:0;border-radius:22px}
  .hero-showcase :deep(.pv-mini .pv-art svg){height:160px}
  .storefront-home .benefits{gap:7px}
  .storefront-home .benefits>div{padding:9px 7px;gap:5px;flex-direction:column;text-align:center;font-size:11px}
  .benefit-icon{flex-basis:32px;width:32px;height:32px}
  .benefit-icon svg{width:19px;height:19px}
  .benefit-copy small{font-size:10px}
  .hero-actions .hero-button,.hero-actions .hospital-hero-link{flex:1 1 43%}
}
@media(max-width:600px){
  header{padding:5px 12px 0}
  header>.store-contact-bar{padding:3px 0 5px;gap:5px;font-size:11px}
  header>.store-contact-bar a{padding:4px 0;font-size:11px}
  header>nav{padding:6px 0;min-height:52px;gap:7px;flex-wrap:nowrap}
  header>nav .brand{gap:7px;font-size:21px}
  header>nav .brand img{width:36px;height:36px;border-radius:9px}
  .brand-wordmark small{font-size:10px}
  header>nav>a.cart-button{display:inline-flex;font-size:11px;min-height:40px;padding:6px 9px}
  header>.store-searchbar{padding:1px 0 8px}
  .store-searchbar form{min-height:45px}
  .store-searchbar form input{font-size:16px;padding:5px 0}
  .storefront-home{padding-top:10px}
  .storefront-home>section{margin-block:15px}
  .storefront-home>.hero.editorial{padding:18px;gap:16px}
  .hero.editorial h1{font-size:clamp(25px,6.6vw,32px);margin:11px 0 8px}
  .hero.editorial>div:first-child>p{font-size:13px;margin-bottom:13px}
  .hero-actions{gap:7px}
  .hero-actions .hero-button,.hero-actions .hospital-hero-link,.hero-actions .hero-detail-link,.hero-actions .hero-contact-link{font-size:12px;padding:8px 9px;min-height:44px}
  .hero-actions .hero-detail-link,.hero-actions .hero-contact-link{flex:1 1 43%}
  .hero-showcase{padding:12px 13px;border-radius:18px}
  .hero-showcase :deep(.pv-mini .pv-art svg){height:134px}
  .hero-showcase .hero-visual-caption strong{font-size:14px}
  .hero-showcase .hero-pager{min-height:40px}
  .visual-collection{padding:9px}
  .visual-collection strong{font-size:13px}
  .visual-collection small{font-size:10px}
  .shelf-item,.recent-tile{min-width:150px;width:150px;flex-basis:150px;padding:9px}
  #catalog .goods-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
  #catalog .goods-card{border-radius:14px}
  #catalog .product-art{min-height:123px;margin:5px;width:calc(100% - 10px);padding:5px;border-radius:10px}
  #catalog .product-art :deep(.pv-mini .catalog-product-photo){height:105px}
  #catalog .product-art :deep(.pv-mini .pv-art svg){height:97px}
  #catalog .product-art :deep(.pv-mini .pv-pack){max-width:138px}
  #catalog .goods-body{padding:8px;gap:6px}
  #catalog .goods-body h3{min-height:44px}
  #catalog .goods-body h3 a{font-size:12px}
  #catalog .goods-body>small,#catalog .card-top>small{font-size:10px}
  #catalog .favorite{min-width:34px;min-height:34px;font-size:20px}
  #catalog .catalog-price{font-size:12px;padding:6px}
  #catalog .card-actions{gap:5px}
  #catalog .card-actions a,#catalog .card-actions button{font-size:10px;min-height:42px;padding:5px 4px}
}
@media(prefers-reduced-motion:reduce){.hero-actions button,.visual-collection,.goods-card{transition:none!important}}
/* Account controls are visible in the top bar at every viewport. */
header>.store-contact-bar>.header-account{display:flex;flex-wrap:wrap;align-items:center;gap:6px;max-width:100%}
header>.store-contact-bar>.header-account>a,header>.store-contact-bar .header-logout{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:5px 12px;border:1px solid #cfe7e5;background:#edf8f7;color:#08635f;font-size:12px;font-weight:700;line-height:1.55;border-radius:8px;white-space:nowrap;box-shadow:none}
header>.store-contact-bar>.header-account>a:hover,header>.store-contact-bar .header-logout:hover{background:#dff3f1;text-decoration:none}
header>.store-contact-bar .header-logout{background:white;border-color:#dbe5e8;color:#28576a}
header>.store-contact-bar .header-account-status{margin:0;flex-basis:100%;font-size:12px;color:#28576a}
@media(max-width:640px){header>.store-contact-bar>.header-account>a,header>.store-contact-bar .header-logout{min-height:44px;padding:5px 10px;font-size:12px}}

.standalone-login .identifier-form label{display:grid;gap:6px;font-weight:700}.standalone-login .identifier-form input{width:100%;min-height:44px}.identifier-summary{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 12px;border:1px solid #d5e5e8;border-radius:10px;margin-bottom:12px}.identifier-summary bdi{overflow-wrap:anywhere;max-width:100%;font-size:13px}.identifier-switch{margin-top:10px;min-height:44px}.google-entry{display:grid;gap:5px;margin-top:12px}.google-entry button,.google-entry a{min-height:44px;text-align:center}.google-entry small{color:#31576a}

.original-brand-mark{display:inline-flex;align-items:center;gap:6px;max-width:max-content;border:1px solid #d5e8e1;background:#f0f8f6;padding:3px 8px;border-radius:8px;color:#075d55;font-size:12px;font-weight:700;line-height:1.6}.original-brand-mark img{width:22px;height:22px;object-fit:contain;flex:none}.other-catalog-jump{display:inline-flex;align-items:center;min-height:44px;text-decoration:none;color:#087d79;font-weight:700}.search-suggestions a[href^='/production-catalog']{display:flex;justify-content:space-between;padding:8px;min-height:44px}@media(max-width:850px){.other-catalog-nav{display:none}}
.storefront-home>.hero.editorial.hero-no-photo{grid-template-columns:1fr}
.search-suggestions [role=listbox]>a{display:flex;align-items:center;gap:10px;padding:9px;color:#234957;text-decoration:none;border-bottom:1px solid #edf2f4;min-height:44px;white-space:normal}.search-suggestions [role=option].active,.search-suggestions [role=option]:hover{background:#e5f3f1}.search-suggestions .suggestion-text{flex:1;min-width:0;overflow-wrap:anywhere;white-space:normal}.search-suggestions [role=option]>span:last-child{flex:none}.search-suggestions [role=option] :deep(.pv-mini){flex:none;width:52px;max-width:22%}

.information-search-art{margin:7px;min-height:165px;border-radius:13px;background:linear-gradient(125deg,#f3f9f8,#e3f0ed);color:#53766e;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px;font-size:12px}.informational-search-card .goods-body{flex:1}.informational-search-card .card-actions{display:block}@media(max-width:640px){.information-search-art{min-height:123px;margin:5px;font-size:10px}}
</style>
