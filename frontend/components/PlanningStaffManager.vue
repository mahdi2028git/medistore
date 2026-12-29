<script setup>
const rows=ref([]),busy=ref(false),message=ref(''),filter=ref('all')
const contact=ref(''),lookupContact=ref(''),found=ref(null),searched=ref(false),lookupBusy=ref(false),lookupMessage=ref(''),selectedStaff=ref(null),inviteLink=ref(''),copyMessage=ref('')
const affiliations={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',office:'دفتر / سایر'}
const roles={ordinary:'کاربر معمولی',tailor:'خیاط',workshop_lead:'مدیر کارگاه',warehouse:'انباردار',warehouse_manager:'مدیر انبار',sales_manager:'مدیر فروش',technical:'مسئول فنی',accounting:'حسابدار',planning_manager:'مدیر برنامه‌ریزی'}
const states={pending:'در انتظار تأیید',active:'فعال',revoked:'غیرفعال'}
const visible=computed(()=>rows.value.filter(p=>filter.value==='all'||p.state===filter.value))
async function load(){busy.value=true;message.value='';try{const data=await $fetch('/api/planning/team',{query:{staff:'1'},cache:'no-store',retry:0});rows.value=Array.isArray(data?.staff)?data.staff.map(p=>({...p,roleDraft:p.role,affiliationDraft:p.affiliation??''})):[]}catch{rows.value=[];message.value='دریافت کاربران انجام نشد. دسترسی مدیر یا ارتباط را بررسی کنید.'}finally{busy.value=false}}
function changeRole(p){if(p.roleDraft==='sales_manager')p.affiliationDraft='office';if(p.roleDraft==='workshop_lead'&&p.affiliationDraft==='office')p.affiliationDraft=''}
async function change(p,revoke=false){
 if(busy.value||(!revoke&&(!p.verified||!p.affiliationDraft)))return
 busy.value=true;message.value=''
 try{await $fetch('/api/planning/team',{method:'POST',body:revoke?{action:'member',userId:p.id,state:'revoked'}:{action:'staff-assign',userId:p.id,role:p.roleDraft,affiliation:p.affiliationDraft},retry:0});await load();notifyVisibleLiveChange('accounts');message.value=revoke?'دسترسی غیرفعال شد.':'عضویت و مسئولیت ذخیره شد.'}
 catch(e){message.value=(e?.statusCode??e?.response?.status)===409?'ابتدا شماره همراه یا ایمیل این حساب باید تأیید شود.':'تغییر دسترسی ذخیره نشد.'}finally{busy.value=false}
}
function resetLookup(){found.value=null;searched.value=false;lookupContact.value='';lookupMessage.value=''}
async function findStaff(){
 if(lookupBusy.value||!contact.value.trim())return
 resetLookup();lookupBusy.value=true
 const value=contact.value.trim()
 try{const result=await $fetch('/api/planning/team',{method:'POST',body:{action:'staff-find',contact:value},retry:0});if(contact.value.trim()!==value)return;lookupContact.value=value;found.value=result.found??null;searched.value=true}
 catch(e){lookupMessage.value=(e?.statusCode??e?.response?.status)===400?'شماره همراه یا ایمیل معتبر وارد کنید.':'جستجو انجام نشد. دوباره تلاش کنید.'}finally{lookupBusy.value=false}
}
async function enrollStaff(){
 if(!found.value||lookupBusy.value)return
 const id=found.value.id;lookupBusy.value=true;lookupMessage.value=''
 try{const result=await $fetch('/api/planning/team',{method:'POST',body:{action:'staff-enroll',contact:lookupContact.value,userId:id},retry:0});if(result.id!==id)throw Error('شناسه نامعتبر');await load();notifyVisibleLiveChange('accounts');filter.value='all';selectedStaff.value=id;resetLookup();contact.value='';message.value=result.state==='pending'?'کاربر به فهرست در انتظار تأیید اضافه شد. مسئولیت و محل فعالیت را مشخص کنید.':'کاربر در فهرست کارکنان انتخاب شد.';await nextTick();document.getElementById('staff-row-'+id)?.scrollIntoView({block:'center',behavior:'smooth'})}
 catch(e){lookupMessage.value=(e?.statusCode??e?.response?.status)===409?'حساب تأییدشده تغییر کرده؛ دوباره جستجو کنید.':'افزودن کاربر انجام نشد.'}finally{lookupBusy.value=false}
}
async function copyInvite(){
 copyMessage.value=''
 try{await navigator.clipboard.writeText(inviteLink.value);copyMessage.value='لینک کپی شد. آن را برای کاربر ارسال کنید.'}
 catch{copyMessage.value='لینک را از کادر بالا انتخاب و کپی کنید.'}
}
onMounted(()=>{inviteLink.value=new URL('/production/register',window.location.origin).href;load()})
useVisibleLiveRefresh(async()=>{await load();return !message.value},{enabled:()=>!busy.value&&!lookupBusy.value&&!rows.value.some(p=>p.roleDraft!==p.role||p.affiliationDraft!==(p.affiliation??'')),interval:120000,scopes:['accounts']})
</script>
<template>
 <section class="staff-panel" dir="rtl" aria-labelledby="staff-heading">
  <header><div><h2 id="staff-heading">مدیریت کاربران</h2><p>ثبت‌نام کارکنان به‌تنهایی دسترسی ایجاد نمی‌کند. پس از تأیید شماره یا ایمیل، مدیر نقش و محل فعالیت را مشخص می‌کند. هیچ‌یک از این نقش‌ها مدیر کل سامانه نیست.</p></div></header>
  <section class="staff-onboard" aria-labelledby="staff-onboard-title">
   <h3 id="staff-onboard-title">ثبت مدیر یا کاربر جدید</h3>
   <p>شماره همراه یا ایمیل تأییدشده فرد را وارد کنید. اگر قبلاً حساب ساخته باشد، او را به فهرست کارکنان اضافه کنید و مسئولیت و محل فعالیت را مشخص کنید.</p>
   <form class="lookup-form" @submit.prevent="findStaff"><label>شماره همراه یا ایمیل<input v-model.trim="contact" type="text" inputmode="text" autocomplete="off" maxlength="254" :disabled="lookupBusy" required placeholder="شماره یا ایمیل کامل" @input="resetLookup"></label><button :disabled="lookupBusy||!contact">{{lookupBusy?'در حال بررسی…':'جستجوی حساب'}}</button></form>
   <p v-if="lookupMessage" role="alert">{{lookupMessage}}</p>
   <div v-if="searched&&found" class="lookup-result"><strong>{{found.name}} · کد {{found.id}}</strong><span dir="ltr">{{found.contactHint}}</span><small>راه ارتباطی تأیید شده · {{found.state?states[found.state]:'هنوز عضو کارکنان نیست'}}</small><button :disabled="lookupBusy" @click="enrollStaff">{{found.state?'انتخاب در فهرست کارکنان':'افزودن به فهرست در انتظار تأیید'}}</button></div>
   <div class="onboarding-link" :class="{highlight:searched&&!found}">
    <p v-if="searched&&!found"><strong>حساب تأییدشده‌ای با این راه ارتباطی پیدا نشد.</strong> از فرد بخواهید ابتدا حساب خود را بسازد و شماره یا ایمیلش را تأیید کند.</p>
    <p v-else>اگر فرد هنوز حساب ندارد، از این لینک برای ثبت‌نام و درخواست عضویت استفاده کند. حساب یا دسترسی مدیریتی از طرف او ساخته نمی‌شود.</p>
    <label>لینک ثبت‌نام کارکنان<input :value="inviteLink" readonly dir="ltr" @focus="$event.target.select()"></label><div class="actions"><button type="button" :disabled="!inviteLink" @click="copyInvite">کپی لینک ثبت‌نام</button><a href="/production/register" target="_blank" rel="noopener">باز کردن صفحه ثبت‌نام</a></div>
    <small v-if="copyMessage" role="status">{{copyMessage}}</small>
   </div>
  </section>
  <div class="staff-filter"><label>وضعیت <select v-model="filter"><option value="all">همه کارکنان</option><option v-for="(label,k) in states" :key="k" :value="k">{{label}}</option></select></label><a href="/production/register">ثبت‌نام / درخواست عضویت کارکنان</a></div>
  <p v-if="busy" role="status">در حال بررسی…</p><p v-if="message" role="status">{{message}}</p>
  <p v-if="!busy&&!visible.length">کاربری با این وضعیت یافت نشد.</p>
  <article v-for="p in visible" :key="p.id" :id="'staff-row-'+p.id" class="staff-row" :class="{selected:p.id===selectedStaff}">
   <div><strong>{{p.name}} · کد {{p.id}}</strong><span v-if="p.mobileHint" dir="rtl">شماره همراه: <bdi dir="ltr">••••{{p.mobileHint}}</bdi></span><span v-if="p.email" dir="ltr">{{p.email}}</span><small :class="{verified:p.verified}">{{p.verified?'راه ارتباطی تأیید شده':'راه ارتباطی هنوز تأیید نشده'}}</small><span class="state">{{states[p.state]}}</span></div>
   <form @submit.prevent="change(p)">
    <label>مسئولیت<select :disabled="busy" v-model="p.roleDraft" @change="changeRole(p)" required><option v-for="(label,k) in roles" :key="k" :value="k">{{label}}</option></select></label>
    <label>محل فعالیت<select :disabled="busy" v-model="p.affiliationDraft" required><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :key="k" :value="k" :disabled="p.roleDraft==='workshop_lead'&&k==='office'||p.roleDraft==='sales_manager'&&k!=='office'">{{label}}</option></select></label>
    <small v-if="p.roleDraft==='sales_manager'">این نقش فعلاً فقط برای مسئولیت فروش ثبت می‌شود و دسترسی مدیریت فروشگاه یا تولید ندارد.</small>
    <div class="actions"><button :disabled="busy||!p.verified||!p.affiliationDraft">{{p.state==='active'?'ذخیره مسئولیت':'تأیید عضویت و مسئولیت'}}</button><button v-if="p.state!=='revoked'" type="button" class="revoke" :disabled="busy" @click="change(p,true)">غیرفعال کردن</button></div>
   </form>
  </article>
 </section>
</template>
<style scoped>
.staff-panel{min-width:0;background:#fff;color:#183748;border:1px solid #dce8e7;border-radius:16px;padding:clamp(12px,2vw,22px)}.staff-panel header,.staff-filter{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.staff-panel h2{margin:0}.staff-panel p{font-size:13px;line-height:1.75;color:#526b77}.staff-filter{align-items:center;margin:15px 0}.staff-filter label,.staff-row label{display:grid;gap:5px;font-size:12px}.staff-panel select,.staff-panel button{font:inherit;min-height:44px;padding:8px 12px;border-radius:9px}.staff-panel select{border:1px solid #bfd4d5;background:#fff;color:#223c4a}.staff-panel button{background:#087b75;color:#fff;border:0}.staff-panel button:disabled{opacity:.55}.staff-panel a{color:#087b75}.staff-row{border:1px solid #dce8e7;border-radius:12px;padding:12px;margin:12px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px}.staff-row>div,.staff-row form{display:grid;gap:7px;min-width:0;overflow-wrap:anywhere}.staff-row small{color:#9e4c20}.staff-row small.verified{color:#086a43}.state{font-size:12px;color:#234c63}.actions{display:flex;gap:8px;flex-wrap:wrap}.staff-panel .revoke{background:#fff;color:#9e4238;border:1px solid #d5b9b5}@media(max-width:600px){.staff-row{grid-template-columns:1fr}.actions button{flex:1}.staff-panel select{width:100%;font-size:16px}}
.staff-onboard{border:1px solid #cfe2df;background:#f4faf9;border-radius:13px;padding:14px;margin:12px 0}.staff-onboard h3{margin:0;color:#155f5c}.staff-onboard label{display:grid;gap:6px;min-width:0;font-size:13px}.lookup-form{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}.lookup-form label{flex:1;min-width:min(100%,230px)}.staff-onboard input{box-sizing:border-box;width:100%;font:inherit;font-size:16px;min-height:44px;background:white;border:1px solid #bed3d1;border-radius:9px;padding:9px}.lookup-result,.onboarding-link{display:grid;gap:8px;border:1px solid #d5e7e4;background:white;padding:12px;margin:12px 0;border-radius:11px}.onboarding-link.highlight{background:#fff8e4;border-color:#e4d7ae}.lookup-result small,.onboarding-link small{font-size:12px;color:#425b62}.onboarding-link .actions{align-items:center}.staff-row.selected{outline:2px solid #1a8e83;scroll-margin-top:15px}.lookup-result button{justify-self:start}
</style>
