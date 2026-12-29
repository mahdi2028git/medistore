<script setup>
import SabaTargetCalendarBoard from '../components/SabaTargetCalendarBoard.vue'
import SabaProformaTargets from '../components/SabaProformaTargets.vue'
import SabaDailyUrgentTargets from '../components/SabaDailyUrgentTargets.vue'
import {computed,ref,onMounted,onBeforeUnmount} from 'vue'
import {tehranToday,digits} from '../shared/saba-survey.mjs'
import {initialTargetDraft,targetDraftPayload,targetEditText} from '../shared/saba-target-draft.mjs'
import {csvOrSheetPaste} from '../shared/saba-commercial-manager-inputs.mjs'
import {previewTargetImport} from '../shared/saba-target-import.mjs'
import {combineTargetScopes,scopedTargetSaves} from '../shared/saba-target-scopes.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import SabaWorkshopDailyCapacity from '../components/SabaWorkshopDailyCapacity.vue'
definePageMeta({layout:'production',path:'/production/targets',alias:['/dashboard/saba-product-targets']})
useHead({title:'هدف تولید کالاها',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),endpoint='/api/planning/saba-product-targets',today=ref(tehranToday().slice(0,7))
const initialDay=typeof route.query.date==='string'?route.query.date:''
const shop=ref(['1','2'].includes(route.query.workshop)?route.query.workshop:'all'),month=ref(typeof route.query.month==='string'&&/^14\d{2}\/\d{2}$/.test(route.query.month)?route.query.month:today.value)
const emptyState=()=>({month:month.value,rows:[],catalog:[],byShop:{},heldCount:0})
const workshops=['1','2']
const visibleShops=computed(()=>shop.value==='all'?workshops:[shop.value])
const state=ref(emptyState()),accessState=ref('checking'),dailyBusy=ref(false),dailyError=ref('')
let dailyTimer=null,lastCapacityFetch=0,dailySeq=0
const dailyByCode=computed(()=>new Map(workshops.flatMap(w=>(state.value.byShop[w]?.dailyCapacity?.records??[]).map(r=>[w+'|'+r.code+'|'+r.unit,r]))))
const dailyFor=g=>dailyByCode.value.get(g.shop+'|'+g.code+'|'+g.basis)
const meanText=g=>dailyFor(g)?.mean!=null?fa(Math.round(dailyFor(g).mean))+' '+g.basis:'نیازمند داده'
const draft=ref({}),touched=ref({}),search=ref(''),filter=ref('all'),category=ref(''),page=ref(1),busy=ref(false),message=ref(''),conflict=ref(false)
const proformaBusy=ref(false)
const excelPreview=ref(null),excelScope=ref(null),excelBusy=ref(false),excelPaste=ref('')
const visibleCatalog=computed(()=>state.value.catalog.filter(g=>visibleShops.value.includes(g.shop)))
function previewTargetRows(rows){excelPreview.value=previewTargetImport(rows,visibleCatalog.value);excelScope.value=shop.value+'|'+month.value}
function readTargetPaste(){previewTargetRows(csvOrSheetPaste(excelPaste.value))}
async function readTargetFile(event){excelPreview.value=null;excelBusy.value=true;try{const file=event.target.files?.[0];if(!file||file.size>3000000)throw Error();if(/\.xlsx$/i.test(file.name)){const mod=await import('read-excel-file/browser');previewTargetRows(await mod.default(file))}else if(/\.(csv|tsv|txt)$/i.test(file.name))previewTargetRows(csvOrSheetPaste(await file.text()));else{excelPreview.value={rows:[],errors:['فایل قدیمی xls را به xlsx تبدیل کنید یا سه ستون را از Excel کپی کنید.']}}}catch{excelPreview.value={rows:[],errors:['فایل اکسل معتبر نیست.']}}finally{excelBusy.value=false}}
function applyTargetFile(){const p=excelPreview.value;if(proformaBusy.value||!p||p.errors.length||!p.rows.length||excelScope.value!==shop.value+'|'+month.value||isPast.value)return;for(const r of p.rows){draft.value[r.code]=String(r.quantity);changed(r.code)}excelPreview.value=null;message.value='هدف‌های فایل اضافه شدند؛ برای ثبت نهایی ذخیره کنید.'}
const edits=computed(()=>Object.keys(touched.value).length>0)
const fa=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(v)
function hydrate(preserve=false){
 if(!preserve)touched.value={}
 draft.value=initialTargetDraft(state.value.catalog,state.value.rows,{past:month.value<today.value,prior:draft.value,touched:touched.value})
 if(!preserve)page.value=1
}
const categories=computed(()=>[...new Set(visibleCatalog.value.map(g=>g.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa')))
const filtered=computed(()=>{
 let list=visibleCatalog.value.filter(g=>(!category.value||g.group===category.value)&&(filter.value==='all'||filter.value==='target'&&draft.value[g.code]!==''))
 const q=digits(search.value).trim()
 if(q){const direct=list.filter(g=>String(g.code).includes(q));const ranked=rankProducts(list,q,{limit:list.length});const matches=Array.isArray(ranked)?ranked:[];const ids=new Set(direct.map(g=>g.code));list=[...direct,...matches.filter(g=>!ids.has(g.code))]}
 return list
})
const pageCount=computed(()=>Math.max(1,Math.ceil(filtered.value.length/40))),shown=computed(()=>filtered.value.slice((page.value-1)*40,page.value*40))
const payload=computed(()=>targetDraftPayload(state.value.catalog,state.value.rows,draft.value,touched.value))
const targetCount=computed(()=>payload.value.rows.length)
const hasErrors=computed(()=>Object.keys(payload.value.errors).length>0)
const isPast=computed(()=>month.value<today.value)
const canSave=computed(()=>!busy.value&&!proformaBusy.value&&!isPast.value&&accessState.value==='ready'&&edits.value&&!hasErrors.value&&!conflict.value)
async function load({preserve=false}={}){
 dailySeq++;busy.value=true;message.value=''
 try{const results=await Promise.all(workshops.map(w=>$fetch(endpoint,{query:{workshop:w,month:month.value,catalog:'1'},retry:0,cache:'no-store'})));state.value=combineTargetScopes(results,month.value);hydrate(preserve);conflict.value=false;if(preserve&&edits.value)message.value='نسخه جدید دریافت شد؛ تغییرات شما حفظ شده‌اند. بررسی و ذخیره کنید.';accessState.value='ready';lastCapacityFetch=Date.now();dailyError.value=results.some(x=>x.dailyCapacity?.error)?'ظرفیت روزانه موقتاً دریافت نشد.':''}
 catch(e){const status=e?.statusCode??e?.response?.status;if(status===401||status===403){state.value=emptyState();draft.value={};touched.value={};conflict.value=false;accessState.value='denied';message.value='برای مشاهده هدف‌ها، با حساب مدیر تولید وارد شوید.'}else{if(accessState.value!=='ready')accessState.value='error';message.value='فهرست کالا باز نشد. اتصال و ماه را بررسی کنید.';month.value=state.value.month}}
 finally{busy.value=false}
}
async function refreshDaily(force=false){
 today.value=tehranToday().slice(0,7)
 if(accessState.value!=='ready'||busy.value||proformaBusy.value||dailyBusy.value||document.visibilityState==='hidden')return
 const rollover=visibleShops.value.some(w=>state.value.byShop[w]?.dailyCapacity?.asOf!==tehranToday()),wait=force?60000:600000
 if(!rollover&&Date.now()-lastCapacityFetch<wait)return
 const m=month.value,seq=dailySeq;dailyBusy.value=true;lastCapacityFetch=Date.now()
 const scopes=[...visibleShops.value]
 try{const results=await Promise.all(scopes.map(w=>$fetch(endpoint,{query:{workshop:w,month:m,capacity:'1'},cache:'no-store',retry:0})));if(seq!==dailySeq||month.value!==m)return
 let partial=false;const byShop={...state.value.byShop}
 for(const [i,x] of results.entries()){const w=scopes[i];if(x.shop!==w||x.month!==m)throw Error('scope');const incoming=x.dailyCapacity,prior=byShop[w].dailyCapacity
 if(incoming?.error&&prior?.records?.length){byShop[w]={...byShop[w],dailyCapacity:{...prior,workshopDaily:incoming.workshopDaily}};partial=true}
 else{byShop[w]={...byShop[w],dailyCapacity:incoming};partial=partial||!!incoming?.error}}
 state.value={...state.value,byShop};dailyError.value=partial?'به‌روزرسانی بخشی از ظرفیت‌ها انجام نشد.':''}
 catch(e){if(seq!==dailySeq||month.value!==m)return;const status=e?.statusCode??e?.response?.status;if(status===401||status===403){state.value=emptyState();draft.value={};touched.value={};conflict.value=false;accessState.value='denied'}else dailyError.value='ظرفیت به‌روز نشد؛ آخرین اطلاعات نمایش داده می‌شود.'}
 finally{dailyBusy.value=false}
}
const onFocus=()=>void refreshDaily(true)
function retryDaily(){lastCapacityFetch=0;void refreshDaily(true)}
onMounted(()=>{load();dailyTimer=setInterval(()=>void refreshDaily(),60000);window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onFocus)})
onBeforeUnmount(()=>{if(dailyTimer!==null)clearInterval(dailyTimer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus)})
function changeWorkshop(){excelPreview.value=null;category.value='';page.value=1;retryDaily()}
function changeScope(){
 excelPreview.value=null;
 month.value=digits(month.value).trim().replace('-','/')
 if(edits.value&&!confirm('تغییرات ذخیره نشده است. ماه را عوض کنیم؟')){month.value=state.value.month;return}
 load()
}
function changed(code){touched.value={...touched.value,[code]:true};message.value=''}
function clearTarget(g){draft.value[g.code]='';changed(g.code)}
function discardEdits(){if(edits.value&&!confirm('تغییرات ذخیره نشده حذف شوند؟'))return;hydrate();message.value=conflict.value?'تغییرات لغو شد؛ نسخه جدید را دریافت کنید.':'تغییرات ذخیره نشده کنار گذاشته شد.'}
function changeToCurrent(){month.value=today.value;changeScope()}
function reloadConflict(){void load({preserve:true})}
async function save(){
 if(!canSave.value)return
 let batches;try{batches=scopedTargetSaves(state.value,draft.value,touched.value)}catch{message.value='کالاهای تغییر یافته را دوباره بررسی کنید.';return}
 busy.value=true;message.value=''
 const outcomes=[]
 try{
 for(const batch of batches){
  try{const x=await $fetch(endpoint,{method:'PUT',query:{workshop:batch.shop,month:month.value},body:{expectedRevision:batch.revision,rows:batch.rows},retry:0})
   if(x.shop!==batch.shop||x.month!==month.value||x.canManage!==true)throw Error('scope')
   const updated={...state.value.byShop[batch.shop],...x}
   state.value=combineTargetScopes(workshops.map(w=>w===batch.shop?updated:state.value.byShop[w]),month.value)
   for(const code of batch.changedCodes)delete touched.value[code]
   outcomes.push('کارگاه '+fa(Number(batch.shop))+': ذخیره شد.')
  }catch(e){const status=e?.statusCode??e?.response?.status
   if(status===401||status===403){state.value=emptyState();draft.value={};touched.value={};conflict.value=false;accessState.value='denied';outcomes.push('دسترسی پایان یافت؛ ذخیره کارگاه‌های بعدی انجام نشد.');break}
   if(status===409)conflict.value=true
   outcomes.push('کارگاه '+fa(Number(batch.shop))+': ذخیره نشد؛ '+(status===409?'نسخه تازه را دریافت کنید.':'دوباره تلاش کنید.'))
  }
 }
 if(accessState.value==='ready')hydrate(true)
 message.value=outcomes.join(' ')
 }finally{busy.value=false}
}
function shownGoal(g){return state.value.rows.find(r=>r.code===g.code)?.quantity}
function risk(g){const n=Number(targetEditText(draft.value[g.code]??''));return g.confirmedDemand!=null&&String(draft.value[g.code]??'').trim()!==''&&Number.isFinite(n)&&n<g.confirmedDemand}
</script>
<template>
 <main dir="rtl" class="targets">
  
  <h1>ثبت و تعیین اهداف تولید</h1>
  <p v-if="accessState==='checking'" role="status">در حال دریافت فهرست…</p><p v-else-if="accessState==='denied'" role="alert">دسترسی مدیر تولید لازم است. <NuxtLink to="/login">ورود به حساب</NuxtLink></p><p v-else-if="accessState==='error'" role="alert">{{message}} <button @click="load">تلاش مجدد</button></p><template v-else><p>هدف پیشنهادی میانگین حداقل و حداکثر ظرفیت ماهانه است. بدون سابقه کافی، هدف خالی می‌ماند. سفارش مشتری جداست.</p>
  <section class="controls"><label>ماه شمسی<input v-model="month" dir="ltr" @change="changeScope" :disabled="busy||proformaBusy" placeholder="۱۴۰۵/۱۰"></label><label>کارگاه<select v-model="shop" @change="changeWorkshop" :disabled="busy||excelBusy||proformaBusy"><option value="all">همه کارگاه‌ها</option><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label><label>جستجوی کالا<input v-model="search" @input="page=1" placeholder="نام، مدل یا کد کالا"></label><label>فیلتر<select v-model="filter" @change="page=1"><option value="all">همه کالاهای تولیدی</option><option value="target">دارای هدف</option></select></label><label>گروه کالا<select v-model="category" @change="page=1"><option value="">همه گروه‌ها</option><option v-for="g in categories" :key="g">{{g}}</option></select></label></section>
  <SabaDailyUrgentTargets v-for="w in visibleShops" :key="w+month" :shop="w" :month="month" :initial-day="initialDay" choose-day/>
  <SabaWorkshopDailyCapacity v-for="w in visibleShops" :key="w" :shop="w" :summary="state.byShop[w]?.dailyCapacity?.workshopDaily" :loading="busy||dailyBusy"/>
  <SabaProformaTargets v-if="!isPast" :month="month" :shops="visibleShops" :catalog="state.catalog" :rows="state.rows" :by-shop="state.byShop" :disabled="busy||excelBusy||edits||conflict" @busy="proformaBusy=$event" @saved="load()"/>
  <section class="save-bar" v-if="!isPast"><h2>ورود هدف از اکسل</h2><p>ستون‌ها: کد، نام کالا و تعداد هدف. پیش‌نمایش را بررسی و ذخیره کنید.</p><input type="file" accept=".xlsx,.csv,.tsv,.xls" :disabled="busy||excelBusy" @change="readTargetFile"><details><summary>کپی سه ستون از Excel (از جمله فایل قدیمی xls)</summary><textarea v-model="excelPaste" rows="4" placeholder="کد کالا، نام محصول، تعداد هدف"></textarea><button type="button" :disabled="busy||proformaBusy||!excelPaste.trim()" @click="readTargetPaste">پیش‌نمایش متن</button></details><template v-if="excelPreview"><p v-for="e in excelPreview.errors" :key="e" class="risk">{{e}}</p><div v-if="excelPreview.rows.length" class="table-wrap"><table><thead><tr><th>کد / محصول</th><th>هدف فعلی</th><th>هدف فایل</th></tr></thead><tbody><tr v-for="r in excelPreview.rows" :key="r.code"><td>{{r.code}} · {{r.name}}<small>کارگاه {{fa(Number(state.catalog.find(g=>g.code===r.code)?.shop))}}</small></td><td>{{draft[r.code]||'—'}}</td><td>{{fa(r.quantity)}} {{r.unit}}</td></tr></tbody></table></div><button :disabled="!!excelPreview.errors.length||!excelPreview.rows.length||busy" @click="applyTargetFile">اعمال به پیش‌نویس</button><button class="secondary" @click="excelPreview=null">انصراف</button></template></section>
  <section v-if="!isPast" class="allocate-section"><h2>تخصیص برنامه</h2><p v-if="shop==='all'">برای تخصیص برنامه، کارگاه ۱ یا ۲ را انتخاب کنید.</p><p v-else-if="edits">ابتدا هدف‌های تغییرکرده را ذخیره کنید.</p><SabaTargetCalendarBoard v-else :key="shop+month+state.byShop[shop]?.revision" :shop="shop" :month="month" :allowed-shops="visibleShops" :catalog="visibleCatalog" :disabled="busy||proformaBusy||edits" allocation-mode/></section><div class="summary"><span>{{fa(filtered.length)}} از {{fa(visibleCatalog.length)}} کالا</span><strong>{{fa(targetCount)}} هدف دستی پس از ذخیره · {{fa(payload.touchedCount)}} تغییر</strong><span v-for="w in visibleShops" :key="w">نسخه کارگاه {{fa(Number(w))}}: {{fa(state.byShop[w]?.revision)}}</span><small v-if="state.heldCount">اهداف قدیمی نیازمند بررسی: {{fa(state.heldCount)}} (در برنامه اعمال نمی‌شوند و حذف نشده‌اند.)</small></div>
  <div class="save-bar" aria-label="ویرایش و ذخیره هدف"><p v-if="isPast">برای تغییر هدف، ماه جاری یا آینده را انتخاب کنید.</p><template v-else><p>تعداد هدف را کنار کالا تغییر دهید. هدف‌های قبلی حفظ و تغییر هر کارگاه جدا ذخیره می‌شود.</p><div class="save-actions"><button type="button" :disabled="!canSave" @click="save">{{busy?'در حال ذخیره…':'ذخیره تغییرات هدف'}}</button><button type="button" class="secondary" v-if="edits" @click="discardEdits" :disabled="busy">انصراف از تغییرات</button><button type="button" v-if="conflict" :disabled="busy" @click="reloadConflict">بارگیری نسخه جدید با حفظ تغییرات</button></div><p v-if="hasErrors" class="risk" role="alert">قبل از ذخیره این موارد را بررسی کنید: <span v-for="(err,code) in payload.errors" :key="code">{{code}}: {{err}}؛ </span></p></template><p v-if="message" role="status">{{message}}</p></div>
  <details v-for="w in visibleShops.filter(w=>state.byShop[w]?.heldTargets?.length)" :key="'held-'+w"><summary>کارگاه {{w}} · اهداف در انتظار تأیید کد کالا</summary><div v-for="r in state.byShop[w].heldTargets" :key="r.code">{{r.name}} · {{r.code}} · {{fa(r.quantity)}} {{r.unit}}<small>{{r.reason}}</small></div></details><p v-if="isPast" class="risk">ماه گذشته فقط خواندنی است. <button type="button" @click="changeToCurrent" :disabled="busy">ویرایش ماه جاری</button></p><p v-for="w in visibleShops.filter(w=>state.byShop[w]?.dailyCapacity?.asOf)" :key="w" class="capacity-note">کارگاه {{fa(Number(w))}}: میانگین روزهای دارای تولید نهایی {{state.byShop[w].dailyCapacity.asOf}}.<span v-if="state.byShop[w].dailyCapacity.partial"> بخشی از داده‌ها نیازمند بررسی است.</span></p><p v-if="dailyError" role="status" class="risk">{{dailyError}} <button type="button" @click="retryDaily" :disabled="dailyBusy">تلاش مجدد</button></p>
  <div class="table-wrap"><table><thead><tr><th>کالا و کد</th><th>هدف ماه</th><th>گروه / کارگاه</th><th>واحد</th><th>میانگین روزانه</th><th>حداقل ظرفیت</th><th>حداکثر ظرفیت</th><th>سفارش قطعی</th></tr></thead><tbody><tr v-for="g in shown" :key="g.code"><td><strong>{{g.name}}</strong><small dir="ltr">{{g.code}}</small><small v-if="g.model&&g.model!==g.name">{{g.model}}</small><NuxtLink v-if="g.eligible" :to="{path:'/production/hourly-capacity',query:{workshop:g.shop,month,code:g.code,unit:g.basis,stage:'finished'}}">ظرفیت ساعتی</NuxtLink></td><td class="target-cell" data-label="هدف ماه" v-if="g.eligible"><label class="target-label"><span>هدف ماه ({{g.basis}})</span><input v-model="draft[g.code]" @input="changed(g.code)" inputmode="numeric" dir="ltr" type="text" autocomplete="off" :disabled="busy||isPast||proformaBusy" :aria-label="'هدف '+g.name" :aria-invalid="!!payload.errors[g.code]" placeholder="تعداد هدف را وارد کنید"></label><small v-if="touched[g.code]" class="edited">تغییر ذخیره نشده</small><small v-if="shownGoal(g)!=null">ذخیره‌شده: {{fa(shownGoal(g))}}</small><small v-else-if="g.capacity?.suggested!=null">پیشنهاد: {{fa(g.capacity.suggested)}} (هنوز ذخیره نشده)</small><small v-else>نیازمند تعیین هدف</small><small v-if="payload.errors[g.code]" class="risk" role="alert">{{payload.errors[g.code]}}</small><small v-if="risk(g)" class="risk">کمتر از سفارش قطعی</small><button v-if="!isPast&&shownGoal(g)!=null" class="clear-target" type="button" :disabled="busy" @click="clearTarget(g)">پاک کردن هدف</button></td><td v-else class="target-cell" data-label="هدف ماه"><small>برای این کارگاه / کالا قابل تعیین نیست</small></td><td data-label="گروه / کارگاه">{{g.group||g.kind}}<small>{{g.shop?'کارگاه '+fa(Number(g.shop)):g.kind}}</small></td><td data-label="واحد">{{g.basis||g.unit||'—'}}</td><td data-label="میانگین روزانه" v-if="g.eligible"><strong>{{meanText(g)}}</strong><details v-if="dailyFor(g)?.observedDays"><summary>{{fa(dailyFor(g).observedDays)}} روز ثبت‌شده</summary><small>حد پایین: {{fa(dailyFor(g).lower)}} · حد بالا: {{fa(dailyFor(g).upper)}}</small><small>بیشترین ثبت روزانه: {{fa(dailyFor(g).peak)}}</small><small>از {{dailyFor(g).first}} تا {{dailyFor(g).last}}</small><small v-if="dailyFor(g).overlapDays||dailyFor(g).ambiguousDays">ثبت‌های تکراری جمع نشده‌اند.</small></details></td><td v-else data-label="میانگین روزانه">—</td><td data-label="حداقل ظرفیت">{{fa(g.capacity?.minimum)}}</td><td data-label="حداکثر ظرفیت">{{fa(g.capacity?.maximum)}}<small v-if="g.capacity?.observedMonths?.length">برآورد سوابق</small><small v-if="g.evidence?.kind==='similar'">ظرفیت روزانه مشابه: {{fa(g.evidence.daily)}} {{g.basis}} · {{g.evidence.peer.reason}} · {{g.evidence.peer.sourceCodes.join('، ')}}</small><small v-if="g.evidence?.exactSingle!=null">یک مشاهده همان کالا: {{fa(g.evidence.exactSingle)}}</small></td><td data-label="سفارش قطعی">{{fa(g.confirmedDemand)}}</td></tr></tbody></table><p v-if="!shown.length">کالایی پیدا نشد.</p></div>
  <div class="pagination"><button @click="page--" :disabled="page<=1">قبلی</button><span>{{fa(page)}} از {{fa(pageCount)}}</span><button @click="page++" :disabled="page>=pageCount">بعدی</button></div>
  <footer><button type="button" :disabled="!canSave" @click="save">ذخیره هدف در برنامه تولید</button><p v-if="!edits&&!isPast">برای ذخیره، ابتدا یک هدف را تغییر دهید.</p><p v-if="message" role="status">{{message}}</p></footer></template>
 
 </main>
</template>
<style scoped>
.targets{max-width:1180px;margin:auto;padding:16px;color:#16473f;background:#f6faf8;min-height:100vh}.targets h1{font-size:clamp(22px,4vw,32px)}nav,.summary,.pagination{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}nav a{color:#17665c}.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;padding:12px;background:white;border-radius:12px}.controls label{display:grid;gap:5px}.targets input,.targets select{min-width:0;width:100%;padding:10px;box-sizing:border-box;border:1px solid #cfe0d9;border-radius:8px;background:white}.summary{padding:14px 0}.table-wrap{overflow:auto;background:white;border:1px solid #dfece7;border-radius:12px}table{width:100%;border-collapse:collapse;min-width:760px;text-align:right}th,td{padding:10px;border-bottom:1px solid #e4eee9;vertical-align:top}th{background:#e8f4ec;color:#225a47}td:first-child{min-width:200px}td.target-cell{min-width:185px;background:#fffbea}.target-label{display:grid;gap:4px;font-weight:700;color:#1c624e}.target-label input{min-height:44px;background:white;border:2px solid #19775b!important;font-size:16px;text-align:right}.target-label input:focus{outline:2px solid #1c624e;outline-offset:2px}.target-label input[aria-invalid=true]{border-color:#a32b31!important}.target-label input:disabled{background:#edf1ef;border-color:#abb9b2!important}.edited{font-weight:700;color:#8b4e00}.clear-target{background:transparent;color:#9c3440;border:1px solid #cfa8a8;min-height:36px;margin-top:4px;padding:4px 8px}.save-bar{position:sticky;top:0;z-index:4;background:#e8f4ec;border:1px solid #c9e2d3;border-radius:10px;padding:8px 10px;margin-bottom:12px;box-shadow:0 2px 6px #16473f12}.save-bar p{margin:4px 0;font-size:.88rem}.save-actions{display:flex;flex-wrap:wrap;gap:6px}.save-actions button{min-height:44px;padding:8px 12px}.save-actions .secondary{background:white;color:#166c57;border:1px solid #cfe0d9}small{display:block;color:#56746a}.risk{color:#a32b31;font-weight:700}.capacity-note{font-size:.88rem;color:#48685f}.targets details{font-size:.85rem;min-width:115px}.targets summary{cursor:pointer;color:#166c57}.pagination{justify-content:center;padding:12px}button{border:0;border-radius:9px;padding:12px;background:#166c57;color:white;font-weight:700;cursor:pointer}button:disabled{opacity:.55}footer{position:sticky;bottom:0;background:#f6faf8;padding:10px 0}footer p{margin:4px 0}
@media(max-width:700px){.targets{padding:10px}.table-wrap{overflow:visible;background:transparent;border:0}table,tbody{display:block;min-width:0;width:100%}thead{display:none}tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;border:1px solid #dfece7;background:white;border-radius:12px;padding:10px;margin-bottom:10px;overflow:hidden}tbody td{display:block;min-width:0;width:auto;padding:6px;border:0;overflow-wrap:anywhere;box-sizing:border-box}tbody td:first-child,tbody td.target-cell{grid-column:1/-1;min-width:0}tbody td.target-cell{border-radius:8px;padding:10px}tbody td:not(:first-child):not(.target-cell)::before{content:attr(data-label);display:block;color:#56746a;font-size:.76rem;margin-bottom:3px}tbody td:first-child{padding-bottom:2px}.save-bar{top:0}.save-actions button{flex:1 1 130px}footer{position:static}}
</style>
