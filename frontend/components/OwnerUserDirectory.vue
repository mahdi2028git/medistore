<script setup>
import {computed,ref,onMounted} from 'vue'
const props=defineProps({customersOnly:Boolean})
const rows=ref([]),total=ref(null),page=ref(1),pageSize=ref(25),query=ref(''),filter=ref(props.customersOnly?'customer':'all'),busy=ref(false),error=ref('')
let request=0
const staffStates={pending:'در انتظار تأیید',active:'فعال',revoked:'غیرفعال'}
const roles={ordinary:'کاربر معمولی',tailor:'خیاط',workshop_lead:'مدیر کارگاه',warehouse:'انباردار',warehouse_manager:'مدیر انبار',sales_manager:'مدیر فروش',technical:'مسئول فنی',accounting:'حسابدار',planning_manager:'مدیر برنامه‌ریزی'}
const affiliations={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',office:'دفتر / سایر'}
const number=n=>Number(n).toLocaleString('fa-IR')
const pages=computed(()=>Math.max(1,Math.ceil((total.value??0)/pageSize.value)))
async function load(target=1){
 const id=++request;busy.value=true;error.value=''
 try{
  const result=await $fetch('/api/admin/users',{method:'POST',body:{q:query.value.trim(),filter:filter.value,page:target},retry:0,cache:'no-store'})
  if(id!==request)return
  rows.value=result.rows;total.value=result.total;page.value=result.page;pageSize.value=result.pageSize
 }catch{if(id===request){rows.value=[];total.value=null;error.value='دریافت فهرست حساب‌ها انجام نشد. دوباره تلاش کنید.'}}
 finally{if(id===request)busy.value=false}
}
onMounted(()=>load())
</script>
<template>
 <section class="account-directory" dir="rtl" aria-label="فهرست حساب‌های ثبت‌شده">
  <header><div><h2>{{customersOnly?'همه حساب‌های مشتریان':'همه حساب‌های ثبت‌شده'}}</h2><p>ثبت‌نام در سایت با عضویت یا دسترسی کارکنان متفاوت است. هر حساب فقط یک‌بار در فهرست می‌آید.</p></div><button type="button" class="secondary" :disabled="busy" @click="load(page)">به‌روزرسانی</button></header>
  <form class="directory-search" @submit.prevent="load(1)">
   <label>جستجوی حساب<input v-model.trim="query" type="search" maxlength="160" placeholder="نام، کد، ایمیل یا شماره همراه" autocomplete="off"></label>
   <label v-if="!customersOnly">فیلتر<select v-model="filter" @change="load(1)"><option value="all">همه حساب‌ها</option><option value="customer">حساب‌های مشتری</option><option value="staff">عضو کارکنان</option><option value="not_staff">بدون عضویت کارکنان</option></select></label>
   <button type="submit" :disabled="busy">جستجو</button>
  </form>
  <p v-if="error" role="alert">{{error}}</p><p v-else-if="busy" role="status">در حال دریافت حساب‌ها…</p>
  <p v-else-if="total!==null" role="status">{{number(total)}} حساب {{query?'مطابق جستجو':''}}</p>
  <p v-if="!busy&&!error&&total===0">حسابی یافت نشد.</p>
  <div v-if="!busy&&rows.length" class="directory-table"><table><thead><tr><th>حساب</th><th>راه ارتباطی</th><th>عضویت کارکنان</th></tr></thead><tbody>
   <tr v-for="r in rows" :key="r.id"><td><strong>{{r.name}}</strong><small>کد {{number(r.id)}} · {{r.accountRole==='customer'?'حساب مشتری':'حساب سامانه'}}</small></td>
   <td><small v-if="r.emailHint"><bdi>{{r.emailHint}}</bdi> · {{r.emailVerified?'تأیید شده':'تأیید نشده'}}</small><small v-if="r.mobileHint">همراه <bdi dir="ltr">••••{{r.mobileHint}}</bdi> · تأیید شده</small><small v-if="r.googleLinked">ورود گوگل تأیید شده</small><small v-if="!r.emailHint&&!r.mobileHint&&!r.googleLinked">اطلاعات ارتباطی موجود نیست</small></td>
   <td><strong>{{r.staffState?staffStates[r.staffState]:'عضو کارکنان نیست'}}</strong><small v-if="r.staffState">{{roles[r.staffRole]||'مسئولیت نامشخص'}} · {{affiliations[r.staffAffiliation]||'محل فعالیت نامشخص'}}</small></td></tr>
  </tbody></table></div>
  <nav v-if="total!==null&&pages>1" class="directory-pages" aria-label="صفحات حساب‌ها"><button :disabled="busy||page<=1" @click="load(page-1)">قبلی</button><span>صفحه {{number(page)}} از {{number(pages)}}</span><button :disabled="busy||page>=pages" @click="load(page+1)">بعدی</button></nav>
 </section>
</template>
<style scoped>
.account-directory{border:1px solid #d5e6e5;background:#fff;border-radius:16px;padding:clamp(12px,2vw,20px);margin:14px 0;color:#183748;min-width:0}.account-directory header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.account-directory h2{margin:0}.account-directory p{color:#486570;font-size:13px;line-height:1.75}.directory-search{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.directory-search label{display:grid;gap:5px;font-size:13px;flex:1;min-width:min(100%,180px)}.directory-search input,.directory-search select{width:100%;min-height:44px;font:inherit;border:1px solid #c5d7db;border-radius:9px;padding:8px;box-sizing:border-box}.account-directory button{min-height:44px;border-radius:9px}.directory-table{overflow:auto}.directory-table table{width:100%;border-collapse:collapse;min-width:440px}.directory-table th,.directory-table td{text-align:start;padding:10px 8px;border-block-end:1px solid #e1ecec;vertical-align:top;overflow-wrap:anywhere}.directory-table th{color:#3f626d;background:#f3f8f8;font-size:12px}.directory-table small{display:block;color:#4f6972;font-size:12px;margin-top:5px}.directory-pages{display:flex;justify-content:center;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap}@media(max-width:600px){.directory-table table{min-width:0}.directory-table thead{display:none}.directory-table tr{display:grid;border:1px solid #dce8e7;border-radius:10px;margin:9px 0;padding:4px}.directory-table td{padding:8px;border-block-end:0}.directory-table td+td{border-block-start:1px solid #edf2f2}.directory-search button{width:100%}}
</style>
