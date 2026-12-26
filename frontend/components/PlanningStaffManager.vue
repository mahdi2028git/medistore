<script setup>
const rows=ref([]),busy=ref(false),message=ref(''),filter=ref('all')
const affiliations={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',office:'دفتر / سایر'}
const roles={ordinary:'کاربر معمولی',tailor:'خیاط',workshop_lead:'مدیر کارگاه',warehouse:'انباردار',warehouse_manager:'مدیر انبار',sales_manager:'مدیر فروش',technical:'مسئول فنی',accounting:'حسابدار',planning_manager:'مدیر برنامه‌ریزی'}
const states={pending:'در انتظار تأیید',active:'فعال',revoked:'غیرفعال'}
const visible=computed(()=>rows.value.filter(p=>filter.value==='all'||p.state===filter.value))
async function load(){busy.value=true;message.value='';try{const data=await $fetch('/api/planning/team',{query:{staff:'1'},cache:'no-store',retry:0});rows.value=Array.isArray(data?.staff)?data.staff.map(p=>({...p,roleDraft:p.role,affiliationDraft:p.affiliation??''})):[]}catch{rows.value=[];message.value='دریافت کاربران انجام نشد. دسترسی مدیر یا ارتباط را بررسی کنید.'}finally{busy.value=false}}
function changeRole(p){if(p.roleDraft==='sales_manager')p.affiliationDraft='office';if(p.roleDraft==='workshop_lead'&&p.affiliationDraft==='office')p.affiliationDraft=''}
async function change(p,revoke=false){
 if(busy.value||(!revoke&&(!p.verified||!p.affiliationDraft)))return
 busy.value=true;message.value=''
 try{await $fetch('/api/planning/team',{method:'POST',body:revoke?{action:'member',userId:p.id,state:'revoked'}:{action:'staff-assign',userId:p.id,role:p.roleDraft,affiliation:p.affiliationDraft},retry:0});await load();message.value=revoke?'دسترسی غیرفعال شد.':'عضویت و مسئولیت ذخیره شد.'}
 catch(e){message.value=(e?.statusCode??e?.response?.status)===409?'ابتدا شماره همراه یا ایمیل این حساب باید تأیید شود.':'تغییر دسترسی ذخیره نشد.'}finally{busy.value=false}
}
onMounted(load)
</script>
<template>
 <section class="staff-panel" dir="rtl" aria-labelledby="staff-heading">
  <header><div><h2 id="staff-heading">مدیریت کاربران</h2><p>ثبت‌نام کارکنان به‌تنهایی دسترسی ایجاد نمی‌کند. پس از تأیید شماره یا ایمیل، مدیر نقش و محل فعالیت را مشخص می‌کند. هیچ‌یک از این نقش‌ها مدیر کل سامانه نیست.</p></div><button :disabled="busy" @click="load">به‌روزرسانی</button></header>
  <div class="staff-filter"><label>وضعیت <select v-model="filter"><option value="all">همه کارکنان</option><option v-for="(label,k) in states" :key="k" :value="k">{{label}}</option></select></label><a href="/production/team">ثبت‌نام / درخواست عضویت کارکنان</a></div>
  <p v-if="busy" role="status">در حال بررسی…</p><p v-if="message" role="status">{{message}}</p>
  <p v-if="!busy&&!visible.length">کاربری با این وضعیت یافت نشد.</p>
  <article v-for="p in visible" :key="p.id" class="staff-row">
   <div><strong>{{p.name}} · کد {{p.id}}</strong><span v-if="p.mobileHint" dir="rtl">شماره همراه: <bdi dir="ltr">••••{{p.mobileHint}}</bdi></span><span v-if="p.email" dir="ltr">{{p.email}}</span><small :class="{verified:p.verified}">{{p.verified?'راه ارتباطی تأیید شده':'راه ارتباطی هنوز تأیید نشده'}}</small><span class="state">{{states[p.state]}}</span></div>
   <form @submit.prevent="change(p)">
    <label>مسئولیت<select v-model="p.roleDraft" @change="changeRole(p)" required><option v-for="(label,k) in roles" :key="k" :value="k">{{label}}</option></select></label>
    <label>محل فعالیت<select v-model="p.affiliationDraft" required><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :key="k" :value="k" :disabled="p.roleDraft==='workshop_lead'&&k==='office'||p.roleDraft==='sales_manager'&&k!=='office'">{{label}}</option></select></label>
    <small v-if="p.roleDraft==='sales_manager'">این نقش فعلاً فقط برای مسئولیت فروش ثبت می‌شود و دسترسی مدیریت فروشگاه یا تولید ندارد.</small>
    <div class="actions"><button :disabled="busy||!p.verified||!p.affiliationDraft">{{p.state==='active'?'ذخیره مسئولیت':'تأیید عضویت و مسئولیت'}}</button><button v-if="p.state!=='revoked'" type="button" class="revoke" :disabled="busy" @click="change(p,true)">غیرفعال کردن</button></div>
   </form>
  </article>
 </section>
</template>
<style scoped>
.staff-panel{min-width:0;background:#fff;color:#183748;border:1px solid #dce8e7;border-radius:16px;padding:clamp(12px,2vw,22px)}.staff-panel header,.staff-filter{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.staff-panel h2{margin:0}.staff-panel p{font-size:13px;line-height:1.75;color:#526b77}.staff-filter{align-items:center;margin:15px 0}.staff-filter label,.staff-row label{display:grid;gap:5px;font-size:12px}.staff-panel select,.staff-panel button{font:inherit;min-height:44px;padding:8px 12px;border-radius:9px}.staff-panel select{border:1px solid #bfd4d5;background:#fff;color:#223c4a}.staff-panel button{background:#087b75;color:#fff;border:0}.staff-panel button:disabled{opacity:.55}.staff-panel a{color:#087b75}.staff-row{border:1px solid #dce8e7;border-radius:12px;padding:12px;margin:12px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px}.staff-row>div,.staff-row form{display:grid;gap:7px;min-width:0;overflow-wrap:anywhere}.staff-row small{color:#9e4c20}.staff-row small.verified{color:#086a43}.state{font-size:12px;color:#234c63}.actions{display:flex;gap:8px;flex-wrap:wrap}.staff-panel .revoke{background:#fff;color:#9e4238;border:1px solid #d5b9b5}@media(max-width:600px){.staff-row{grid-template-columns:1fr}.actions button{flex:1}.staff-panel select{width:100%;font-size:16px}}
</style>
