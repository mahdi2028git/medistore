<script setup>
import {computed,ref,onMounted} from 'vue'
const props=defineProps({initialPending:{type:Boolean,default:false}})
const pendingOnly=ref(props.initialPending)
const rows=ref([]),total=ref(null),page=ref(1),pageSize=ref(25),query=ref(''),busy=ref(false),error=ref('')
let request=0
const roleDraft=ref(null),roleBusy=ref(false),roleMessage=ref('')
const verified=r=>r.phoneVerified||r.emailVerified||r.googleLinked
const editable=r=>r.accountRole==='customer'
const expected=r=>({state:r.staffState,role:r.staffRole,affiliation:r.staffAffiliation,delegateScope:r.staffDelegationScope??null})
const staffStates={pending:'در انتظار تأیید',active:'فعال',revoked:'غیرفعال'}
const roles={ordinary:'کاربر معمولی',tailor:'خیاط',workshop_lead:'مدیر کارگاه',warehouse:'انباردار',warehouse_manager:'مدیر انبار',sales_manager:'مدیر فروش',technical:'مسئول فنی',accounting:'حسابدار',planning_manager:'مدیر برنامه‌ریزی',ceo:'مدیرعامل (CEO)'}
const affiliations={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',office:'اداری'}
const delegatorRoles=['ceo','technical','planning_manager']
const delegationScopes={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',both:'هر دو کارگاه'}
const number=n=>Number(n).toLocaleString('fa-IR')
const pages=computed(()=>Math.max(1,Math.ceil((total.value??0)/pageSize.value)))
async function load(target=1){
 const id=++request;busy.value=true;error.value=''
 try{
  const result=await $fetch('/api/admin/users',{method:'POST',body:{q:query.value.trim(),filter:pendingOnly.value?'pending':'all',page:target},retry:0,cache:'no-store'})
  if(id!==request)return
  rows.value=result.rows;total.value=result.total;page.value=result.page;pageSize.value=result.pageSize
 }catch{if(id===request){rows.value=[];total.value=null;error.value='دریافت فهرست حساب‌ها انجام نشد. دوباره تلاش کنید.'}}
 finally{if(id===request)busy.value=false}
}
function openRole(r,action){
 if(roleBusy.value||!editable(r)||(!verified(r)&&action!=='revoke'))return
 roleMessage.value=''
 const role=r.staffRole||'ordinary'
 roleDraft.value={id:r.id,name:r.name,action,expected:expected(r),role,affiliation:['sales_manager','ceo'].includes(role)?'office':r.staffAffiliation||'',delegateScope:r.staffDelegationScope||(r.staffState&&['technical','planning_manager'].includes(role)?'none':''),confirmed:false}
}
function selectRole(){
 const p=roleDraft.value
 if(['sales_manager','ceo'].includes(p.role))p.affiliation='office'
 p.delegateScope=''
 if(p.role==='workshop_lead'&&p.affiliation==='office')p.affiliation=''
 p.confirmed=false
}
async function saveRole(){
 const p=roleDraft.value
 if(!p||roleBusy.value||!p.confirmed||(p.action==='assign'&&(!p.affiliation||(delegatorRoles.includes(p.role)&&!p.delegateScope))))return
 roleBusy.value=true;roleMessage.value=''
 try{
  const result=await $fetch('/api/admin/users/role',{method:'POST',body:{userId:p.id,action:p.action,expected:p.expected,role:p.role,affiliation:p.affiliation,delegateScope:p.action==='assign'&&p.delegateScope&&p.delegateScope!=='none'?p.delegateScope:null,confirmed:true},retry:0,cache:'no-store'})
  if(result.id!==p.id)throw Error('شناسه نامعتبر')
  roleDraft.value=null
  notifyVisibleLiveChange('accounts')
  await load(page.value)
  if(p.action==='enroll'){
   const found=rows.value.find(r=>r.id===p.id)
   if(found){roleBusy.value=false;openRole(found,'assign')}
   roleMessage.value='عضویت در انتظار تأیید ثبت شد؛ حالا مسئولیت و محل فعالیت را مشخص کنید.'
  }else roleMessage.value=p.action==='revoke'?'دسترسی کارکنان غیرفعال شد؛ حساب مشتری همچنان فعال است.':'مسئولیت و دسترسی ذخیره شد.'
 }catch(e){
  roleDraft.value=null
  await load(page.value)
  roleMessage.value=(e?.statusCode??e?.response?.status)===409?'وضعیت یا تأیید حساب تغییر کرده؛ دوباره کاربر را انتخاب کنید.':'تغییر دسترسی ذخیره نشد.'
 }finally{roleBusy.value=false}
}
onMounted(()=>load())
useVisibleLiveRefresh(async()=>{await load(page.value);return !error.value},{enabled:()=>!busy.value&&!roleBusy.value&&!roleDraft.value,interval:60000,scopes:['accounts']})
</script>
<template>
 <section class="account-directory" dir="rtl" aria-label="فهرست حساب‌های ثبت‌شده">
  <form class="directory-search" @submit.prevent="roleDraft=null;load(1)">
   <label>جستجوی حساب<input v-model.trim="query" type="search" maxlength="160" placeholder="نام، کد، ایمیل یا شماره همراه" autocomplete="off"></label>
   <button type="submit" :disabled="busy">جستجو</button>
  </form>
  <div class="directory-filters" aria-label="فیلتر عضویت"><button type="button" class="secondary" :aria-pressed="!pendingOnly" :disabled="busy||roleBusy" @click="pendingOnly=false;load(1)">همه کاربران</button><button type="button" class="secondary" :aria-pressed="pendingOnly" :disabled="busy||roleBusy" @click="pendingOnly=true;load(1)">در انتظار تأیید</button></div>
  <p v-if="roleMessage" role="status" class="role-message">{{roleMessage}}</p>
  <p v-if="error" role="alert">{{error}}</p><p v-else-if="busy" role="status">در حال دریافت حساب‌ها…</p>
  <p v-else-if="total!==null" role="status">{{number(total)}} حساب {{query?'مطابق جستجو':''}}</p>
  <p v-if="!busy&&!error&&total===0">حسابی یافت نشد.</p>
  <div v-if="!busy&&rows.length" class="directory-table"><table><thead><tr><th>حساب</th><th>راه ارتباطی</th><th>عضویت کارکنان</th></tr></thead><tbody>
   <tr v-for="r in rows" :key="r.id"><td><strong>{{r.name}}</strong><small>کد {{number(r.id)}} · {{r.accountRole==='customer'?'حساب مشتری':'حساب سامانه'}}</small></td>
   <td><small v-if="r.emailHint"><bdi>{{r.emailHint}}</bdi> · {{r.emailVerified?'تأیید شده':'تأیید نشده'}}</small><small v-if="r.mobileHint">همراه <bdi dir="ltr">••••{{r.mobileHint}}</bdi> · تأیید شده</small><small v-if="r.googleLinked">ورود گوگل تأیید شده</small><small v-if="!r.emailHint&&!r.mobileHint&&!r.googleLinked">اطلاعات ارتباطی موجود نیست</small></td>
   <td><strong>{{r.staffState?staffStates[r.staffState]:'عضو کارکنان نیست'}}</strong><small v-if="r.staffState">{{roles[r.staffRole]||'مسئولیت نامشخص'}} · {{affiliations[r.staffAffiliation]||'محل فعالیت نامشخص'}}</small><small v-if="r.staffDelegationScope">مدیریت کارکنان: {{delegationScopes[r.staffDelegationScope]}}</small>
    <div v-if="editable(r)" class="directory-role-actions">
     <button v-if="verified(r)" type="button" class="secondary" :disabled="roleBusy" @click="openRole(r,r.staffState?'assign':'enroll')">{{r.staffState==='active'?'تغییر نقش':r.staffState==='pending'?'تأیید عضویت و نقش':r.staffState==='revoked'?'فعال‌سازی و تعیین نقش':'افزودن به کارکنان'}}</button>
     <small v-else class="unverified">برای تعیین نقش، تأیید همراه یا ایمیل لازم است.</small>
     <button v-if="['active','pending'].includes(r.staffState)" type="button" class="role-revoke" :disabled="roleBusy" @click="openRole(r,'revoke')">غیرفعال کردن دسترسی</button>
    </div>
    <small v-else>حساب سامانه قابل تغییر نیست.</small>
   </td></tr>
  </tbody></table></div>
  <div v-if="roleDraft" class="directory-role-overlay" @click.self="!roleBusy&&(roleDraft=null)">
   <form class="directory-role-dialog" role="dialog" aria-modal="true" aria-labelledby="directory-role-heading" @submit.prevent="saveRole">
    <header><h3 id="directory-role-heading">{{roleDraft.action==='enroll'?'افزودن به کارکنان':roleDraft.action==='revoke'?'غیرفعال کردن دسترسی':'تعیین مسئولیت کاربر'}}</h3><button type="button" class="secondary" :disabled="roleBusy" @click="roleDraft=null">بستن</button></header>
    <strong>{{roleDraft.name}} · کد {{number(roleDraft.id)}}</strong>
    <p v-if="roleDraft.action==='enroll'">این حساب فقط به فهرست کارکنان در انتظار تأیید اضافه می‌شود؛ هنوز هیچ دسترسی مدیریتی ندارد.</p>
    <p v-else-if="roleDraft.action==='revoke'">فقط دسترسی کارکنان غیرفعال می‌شود؛ حساب مشتری و سفارش‌ها حذف نمی‌شوند.</p>
    <template v-else>
     <label>مسئولیت<select v-model="roleDraft.role" required :disabled="roleBusy" @change="selectRole"><option v-for="(label,k) in roles" :key="k" :value="k">{{label}}</option></select></label>
     <label>محل فعالیت<select v-model="roleDraft.affiliation" required :disabled="roleBusy" @change="roleDraft.confirmed=false"><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :key="k" :value="k" :disabled="roleDraft.role==='workshop_lead'&&k==='office'||['sales_manager','ceo'].includes(roleDraft.role)&&k!=='office'">{{label}}</option></select></label>
     <label v-if="delegatorRoles.includes(roleDraft.role)">محدوده مدیریت کارکنان تولید<select v-model="roleDraft.delegateScope" required :disabled="roleBusy" @change="roleDraft.confirmed=false"><option value="">انتخاب کنید</option><option v-if="roleDraft.role!=='ceo'" value="none">بدون اختیار تعیین نقش کارکنان</option><option v-for="(label,k) in delegationScopes" :key="k" :value="k">{{label}}</option></select></label>
     <p v-if="roleDraft.role==='ceo'">مدیرعامل فقط به بخش‌های مجاز تولید و مدیریت کارکنان همان محدوده دسترسی دارد؛ مدیر کل فروشگاه یا سامانه نیست.</p>
     <p v-if="roleDraft.role==='sales_manager'">این نقش فعلاً فقط برای مسئولیت فروش ثبت می‌شود و دسترسی مدیریت فروشگاه یا تولید ندارد.</p>
     <p>این تغییر فقط نقش کارکنان را تعیین می‌کند؛ هیچ‌کدام از نقش‌ها مدیر اصلی سامانه نیست.</p>
    </template>
    <label class="role-confirm"><input v-model="roleDraft.confirmed" type="checkbox" :disabled="roleBusy"> این تغییر برای همین حساب را تأیید می‌کنم.</label>
    <button type="submit" :disabled="roleBusy||!roleDraft.confirmed||(roleDraft.action==='assign'&&(!roleDraft.affiliation||(delegatorRoles.includes(roleDraft.role)&&!roleDraft.delegateScope)))">{{roleBusy?'در حال ذخیره…':'تأیید و ذخیره'}}</button>
   </form>
  </div>
  <nav v-if="total!==null&&pages>1" class="directory-pages" aria-label="صفحات حساب‌ها"><button :disabled="busy||page<=1" @click="roleDraft=null;load(page-1)">قبلی</button><span>صفحه {{number(page)}} از {{number(pages)}}</span><button :disabled="busy||page>=pages" @click="roleDraft=null;load(page+1)">بعدی</button></nav>
 </section>
</template>
<style scoped>
.account-directory{border:1px solid #d5e6e5;background:#fff;border-radius:16px;padding:clamp(12px,2vw,20px);margin:14px 0;color:#183748;min-width:0}.account-directory header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.account-directory p{color:#486570;font-size:13px;line-height:1.75}.directory-search{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.directory-search label{display:grid;gap:5px;font-size:13px;flex:1;min-width:min(100%,180px)}.directory-search input,.directory-search select{width:100%;min-height:44px;font:inherit;border:1px solid #c5d7db;border-radius:9px;padding:8px;box-sizing:border-box}.account-directory button{min-height:44px;border-radius:9px}.directory-table{overflow:auto}.directory-table table{width:100%;border-collapse:collapse;min-width:440px}.directory-table th,.directory-table td{text-align:start;padding:10px 8px;border-block-end:1px solid #e1ecec;vertical-align:top;overflow-wrap:anywhere}.directory-table th{color:#3f626d;background:#f3f8f8;font-size:12px}.directory-table small{display:block;color:#4f6972;font-size:12px;margin-top:5px}.directory-pages{display:flex;justify-content:center;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap}@media(max-width:600px){.directory-table table{min-width:0}.directory-table thead{display:none}.directory-table tr{display:grid;border:1px solid #dce8e7;border-radius:10px;margin:9px 0;padding:4px}.directory-table td{padding:8px;border-block-end:0}.directory-table td+td{border-block-start:1px solid #edf2f2}.directory-search button{width:100%}}
.directory-role-actions{display:grid;gap:6px;margin-top:8px;align-items:start}.directory-role-actions button{width:fit-content;padding:6px 10px}.directory-role-actions .role-revoke{color:#8e3f36;background:white;border:1px solid #d5b9b5}.directory-role-actions .unverified{color:#9e4c20}.directory-role-overlay{position:fixed;inset:0;background:#163b47a3;display:grid;place-items:center;z-index:100;padding:15px;box-sizing:border-box}.directory-role-dialog{display:grid;gap:12px;background:white;border-radius:16px;padding:18px;width:min(100%,440px);max-height:90vh;overflow:auto;box-sizing:border-box;box-shadow:0 12px 45px #163b4745}.directory-role-dialog h3{margin:0}.directory-role-dialog label{display:grid;gap:6px}.directory-role-dialog select{width:100%;min-height:44px;font:inherit;border:1px solid #bfd4d5;border-radius:9px;padding:8px;box-sizing:border-box}.directory-role-dialog .role-confirm{display:flex;align-items:center;gap:8px;font-size:13px}.role-confirm input{width:20px;height:20px;flex-shrink:0}.role-message{padding:10px;border-radius:8px;background:#edf8f3}.directory-role-dialog button{padding:8px 12px}
.directory-filters{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.directory-filters button[aria-pressed=true]{background:#087b75;color:#fff;border-color:#087b75}
</style>
