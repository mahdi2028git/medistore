<script setup>
import {computed,ref,onMounted} from 'vue'
definePageMeta({layout:'production',path:'/production/staff'})
useHead({title:'مدیریت کارکنان تولید | صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const rows=ref([]),total=ref(0),page=ref(1),pageSize=ref(25),query=ref(''),workshops=ref([]),busy=ref(false),denied=ref(false),message=ref(''),draft=ref(null),saving=ref(false)
const roles={ordinary:'کارمند تولید',tailor:'خیاط',workshop_lead:'مدیر کارگاه'},units={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲'},states={pending:'در انتظار تأیید',active:'فعال',revoked:'غیرفعال'}
const num=n=>Number(n).toLocaleString('fa-IR'),pages=computed(()=>Math.max(1,Math.ceil(total.value/pageSize.value)))
async function load(target=1){
 if(busy.value)return
 busy.value=true;denied.value=false
 try{
  const result=await $fetch('/api/planning/staff-roles',{method:'POST',body:{action:'list',q:query.value,page:target},cache:'no-store',retry:0})
  rows.value=result.rows;total.value=result.total;page.value=result.page;pageSize.value=result.pageSize;workshops.value=result.workshops
 }catch(e){rows.value=[];workshops.value=[];denied.value=[401,403].includes(e?.statusCode??e?.response?.status);message.value=denied.value?'دسترسی مدیریت کارکنان تولید برای این حساب فعال نیست.':'دریافت فهرست انجام نشد.'}
 finally{busy.value=false}
}
function select(r,action){
 if(saving.value||action==='assign'&&!r.verified)return
 message.value=''
 draft.value={id:r.id,name:r.name,action,role:r.staffRole,affiliation:r.staffAffiliation,expected:{state:r.staffState,role:r.staffRole,affiliation:r.staffAffiliation,delegateScope:null},confirmed:false}
}
async function save(){
 const p=draft.value
 if(!p||!p.confirmed||saving.value)return
 saving.value=true
 try{
  await $fetch('/api/planning/staff-roles',{method:'POST',body:{action:p.action,userId:p.id,role:p.role,affiliation:p.affiliation,expected:p.expected,confirmed:true},retry:0})
  draft.value=null;await load(page.value);message.value=p.action==='revoke'?'دسترسی تولید غیرفعال شد.':'مسئولیت ذخیره شد.'
 }catch(e){draft.value=null;await load(page.value);message.value=(e?.statusCode??e?.response?.status)===409?'وضعیت یا تأیید حساب تغییر کرده؛ دوباره کاربر را انتخاب کنید.':'تغییر دسترسی تأیید نشد.'}
 finally{saving.value=false}
}
onMounted(()=>load())
</script>
<template>
 <main class="production-staff" dir="rtl">
  <h1>مدیریت کارکنان تولید</h1>
  <p v-if="workshops.length">{{workshops.map(w=>units[w]).join('، ')}}</p>
  <form v-if="!denied" class="staff-search" @submit.prevent="load(1)"><label>جستجوی کارمند<input v-model.trim="query" type="search" maxlength="100" placeholder="نام یا کد کاربر" autocomplete="off"></label><button :disabled="busy||saving">جستجو</button></form>
  <p v-if="message" role="status">{{message}}</p>
  <p v-if="busy" role="status">در حال دریافت فهرست…</p>
  <p v-else-if="!denied&&!rows.length">کاربری یافت نشد.</p>
  <div v-if="!denied&&!busy" class="staff-table"><table v-if="rows.length"><thead><tr><th>نام / کد</th><th>مسئولیت و کارگاه</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody><tr v-for="r in rows" :key="r.id">
   <td><strong>{{r.name}}</strong><small>کد {{num(r.id)}}</small></td>
   <td>{{roles[r.staffRole]}} · {{units[r.staffAffiliation]}}</td><td>{{states[r.staffState]}}<small :class="{unverified:!r.verified}">{{r.verified?'حساب تأییدشده':'تأیید همراه یا ایمیل لازم است'}}</small></td>
   <td><button v-if="r.verified" type="button" class="secondary" :disabled="saving" @click="select(r,'assign')">{{r.staffState==='pending'?'تأیید عضویت و نقش':r.staffState==='revoked'?'فعال‌سازی و تعیین نقش':'تغییر نقش'}}</button><button v-if="['pending','active'].includes(r.staffState)" type="button" class="revoke" :disabled="saving" @click="select(r,'revoke')">غیرفعال کردن</button></td>
  </tr></tbody></table></div>
  <nav v-if="!denied&&pages>1" class="staff-pages"><button :disabled="busy||page<=1" @click="load(page-1)">قبلی</button><span>صفحه {{num(page)}} از {{num(pages)}}</span><button :disabled="busy||page>=pages" @click="load(page+1)">بعدی</button></nav>
  <div v-if="draft" class="role-overlay" @click.self="!saving&&(draft=null)"><form role="dialog" aria-modal="true" aria-labelledby="role-title" class="role-dialog" @submit.prevent="save">
   <header><h2 id="role-title">{{draft.action==='revoke'?'غیرفعال کردن دسترسی':'تعیین مسئولیت'}}</h2><button type="button" class="secondary" :disabled="saving" @click="draft=null">بستن</button></header>
   <strong>{{draft.name}} · کد {{num(draft.id)}}</strong>
   <template v-if="draft.action==='assign'"><label>مسئولیت<select v-model="draft.role" :disabled="saving" @change="draft.confirmed=false"><option v-for="(label,k) in roles" :key="k" :value="k">{{label}}</option></select></label><label>کارگاه<select v-model="draft.affiliation" :disabled="saving" @change="draft.confirmed=false"><option v-for="w in workshops" :key="w" :value="w">{{units[w]}}</option></select></label></template>
   <p v-else>فقط دسترسی تولید غیرفعال می‌شود؛ حساب کاربر حذف نمی‌شود.</p>
   <label class="confirm"><input v-model="draft.confirmed" type="checkbox" :disabled="saving"> این تغییر را برای همین کاربر تأیید می‌کنم.</label><button :disabled="saving||!draft.confirmed">{{saving?'در حال ذخیره…':'تأیید و ذخیره'}}</button>
  </form></div>
 </main>
</template>
<style scoped>
.production-staff{max-width:1180px;margin:0 auto;padding:16px;box-sizing:border-box;color:#183748;background:#f7f8fa;min-height:60vh}.production-staff h1{font-size:clamp(20px,4vw,27px);margin:4px 0}.staff-search{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin:15px 0}.staff-search label,.role-dialog label{display:grid;gap:5px;font-size:13px}.staff-search label{flex:1;min-width:min(100%,180px)}.production-staff input,.production-staff select{font:inherit;min-height:44px;padding:8px;border:1px solid #c5d7db;border-radius:9px;box-sizing:border-box}.production-staff button{min-height:44px;padding:8px 12px;border-radius:9px}.staff-table{overflow:auto;background:white;border:1px solid #d5e6e5;border-radius:12px;padding:10px}.staff-table table{width:100%;border-collapse:collapse;min-width:500px}.staff-table th,.staff-table td{padding:10px 8px;border-bottom:1px solid #e1ecec;text-align:start;vertical-align:top}.staff-table th{background:#edf6f5}.staff-table small{display:block;color:#526b77;font-size:12px;margin-top:5px}.staff-table button{display:block;margin:4px 0}.staff-table .revoke{background:white;border:1px solid #d5b9b5;color:#8e3f36}.staff-table .unverified{color:#9e4c20}.staff-pages{display:flex;align-items:center;justify-content:center;gap:8px;margin:12px}.role-overlay{position:fixed;inset:0;background:#163b47a3;display:grid;place-items:center;z-index:100;padding:15px}.role-dialog{display:grid;gap:12px;background:white;border-radius:16px;padding:18px;width:min(100%,440px);max-height:90vh;overflow:auto;box-sizing:border-box}.role-dialog header{display:flex;justify-content:space-between;align-items:start;gap:10px}.role-dialog h2{margin:0;font-size:20px}.role-dialog .confirm{display:flex;align-items:center;gap:8px}.role-dialog .confirm input{min-height:0;width:20px;height:20px}@media(max-width:600px){.staff-table table{min-width:0}.staff-table thead{display:none}.staff-table tr{display:grid;padding:4px;border:1px solid #dce8e7;border-radius:9px;margin:8px 0}.staff-table td{padding:8px}.staff-search button{width:100%}}
</style>