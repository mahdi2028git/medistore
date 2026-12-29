<script setup>
import {ref,onMounted} from 'vue'
import {solar,tehranToday} from '../shared/saba-survey.mjs'
definePageMeta({layout:'production',path:'/production/report-review',alias:['/dashboard/saba-operator-report-review']})
useHead({title:'بررسی گزارش تولید | صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const route=useRoute(),endpoint='/api/admin/saba-operator-report-review'
const shop=ref(['1','2'].includes(route.query.workshop)?route.query.workshop:'1'),date=ref(typeof route.query.date==='string'&&solar(route.query.date)?solar(route.query.date):tehranToday()),data=ref(null),loading=ref(false),saving=ref(false),error=ref(''),notice=ref(''),selected=ref(null),decision=ref(''),reason=ref(''),confirmed=ref(false)
const fa=v=>String(v??'').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d]),show=v=>v==null?'ثبت نشده':fa(v),stage=r=>r.stage==='pack'?'بسته‌بندی نهایی':r.stage==='cut'?'برش':'کار مرحله‌ای',status=s=>({pending:'در انتظار بررسی',approved:'تأیید مدیر',rejected:'رد شده',unknown:'نیازمند بررسی سابقه'})[s]||'نامشخص'
function cancel(){if(saving.value)return;selected.value=null;decision.value='';reason.value='';confirmed.value=false}
async function load(preserveNotice=false){
 if(loading.value||saving.value)return
 const d=solar(date.value);if(!d||d>tehranToday()){error.value='تاریخ معتبر انتخاب کنید.';return}
 loading.value=true;error.value='';if(!preserveNotice)notice.value='';data.value=null;cancel()
 try{const x=await $fetch(endpoint,{query:{workshop:shop.value,date:d},cache:'no-store',retry:0});if(x.date!==d||x.shop!==shop.value||!Array.isArray(x.reports))throw Error('scope');data.value=x;date.value=d}
 catch{error.value='گزارش‌ها باز نشدند. حساب مدیر و دسترسی را بررسی کنید.'}
 finally{loading.value=false}
}
function choose(report,value){if(report.status!=='pending'||saving.value)return;selected.value=report;decision.value=value;reason.value='';confirmed.value=false;error.value=''}
async function apply(){
 if(!selected.value||!confirmed.value||saving.value||!['approved','rejected'].includes(decision.value))return
 if(decision.value==='rejected'&&reason.value.trim().length<3){error.value='دلیل رد گزارش را وارد کنید.';return}
 const request={id:selected.value.id,date:selected.value.date,shop:selected.value.shop,decision:decision.value,reason:reason.value,confirmed:true}
 saving.value=true;error.value=''
 try{const result=await $fetch(endpoint,{method:'POST',body:request,retry:0,cache:'no-store'});if(!result?.ok||result.id!==request.id||result.status!==request.decision)throw Error('receipt');notifyVisibleLiveChange('production-reports');notice.value=request.decision==='approved'?'گزارش با همین مقادیر تأیید شد.':'گزارش رد شد.';saving.value=false;cancel();await load(true)}
 catch{error.value='ثبت تصمیم تأیید نشد. گزارش را دوباره بررسی کنید.'}
 finally{saving.value=false}
}
onMounted(()=>load())
useVisibleLiveRefresh(async()=>{await load(true);return !error.value},{enabled:()=>!loading.value&&!saving.value&&!selected.value&&!!solar(date.value),interval:120000,scopes:['production-reports','production-plan']})
</script>
<template>
 <main class="review-shell" dir="rtl"><h1>بررسی گزارش‌های روزانه تولید</h1><p>گزارش‌های ارسالی در این صفحه بررسی می‌شوند. تأیید مدیر تولید واقعی را تأیید می‌کند، نه سفارش مشتری یا تغییر موجودی انبار.</p>
 <div class="scope"><label>کارگاه<select v-model="shop" :disabled="saving||loading||!!selected" @change="load()"><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option></select></label><label>تاریخ شمسی<input v-model="date" :disabled="saving||loading||!!selected" dir="ltr" @change="load()"></label></div>
 <p v-if="loading" role="status">در حال دریافت…</p><p v-if="notice" role="status" class="ok">{{notice}}</p><p v-if="error" role="alert" class="error">{{error}}</p>
 <template v-if="data"><p v-if="data.truncated||data.invalid" class="error">بخشی از گزارش‌ها نیازمند بررسی جداگانه است.</p><p v-if="!data.reports.length">برای این کارگاه و تاریخ گزارش ثبت نشده است.</p>
 <section v-for="r in data.reports" :key="r.id" class="card"><h2>{{fa(r.date)}} · کارگاه {{fa(r.shop)}} <small>{{status(r.status)}}</small></h2><p v-if="r.unverifiedForm" class="notice">گزارش بدون ورود ارسال شده؛ آن را با کارگاه بررسی کنید.</p><p>قطعی برق {{fa(r.power)}} دقیقه · <bdi dir="ltr">{{r.id}}</bdi></p>
  <div v-for="(x,i) in r.rows" :key="i" class="row"><strong>{{x.name}} · {{x.code}}</strong><p>{{stage(x)}} / ایستگاه {{fa(x.station)}}: {{fa(x.quantity)}} {{x.unit}}</p><p v-if="x.stage==='cut'"><template v-if="x.rollCount!==null||x.rollLengthMeters!==null">قد طاقه {{show(x.rollLengthMeters)}} متر، تعداد طاقه {{show(x.rollCount)}}، </template><template v-else>طول لایه {{show(x.cutLengthMeters)}} متر، تعداد لایه {{show(x.cutLengths)}}، </template>مصرف خالص {{show(x.netMeters)}} متر، ضایعات {{show(x.wasteMeters)}} متر</p>
   <p v-if="x.formula">فرمول {{fa(x.formula.code)}} / نسخه {{fa(x.formula.version)}} · {{x.formula.scope==='whole-product'?'استاندارد کل محصول':'استاندارد ایستگاه برش'}}</p><p v-else>فرمول معتبر ثبت نشده است.</p>
   <p v-for="m in x.materials" :key="m.code">{{m.name}} — استاندارد {{show(m.expected)}}، مصرف واقعی {{show(m.net)}}، ضایعات {{show(m.waste)}} {{m.unit}}</p><p v-for="m in x.consumables??[]" :key="'extra-'+m.code">قلم مصرفی اضافه: {{m.name}} — مصرف واقعی {{show(m.net)}}، ضایعات {{show(m.waste)}} {{m.unit}}</p>
  </div>
  <p v-if="r.reason">توضیح بررسی: {{r.reason}}</p><div v-if="r.status==='pending'" class="choices"><button type="button" :disabled="saving" @click="choose(r,'approved')">تأیید گزارش تولید</button><button type="button" class="secondary" :disabled="saving" @click="choose(r,'rejected')">رد گزارش</button></div>
  <form v-if="selected?.id===r.id" class="decision" @submit.prevent="apply"><h3>{{decision==='approved'?'تأیید نهایی گزارش':'رد گزارش'}}</h3><label>توضیح {{decision==='rejected'?'(ضروری)':'(اختیاری)'}}<textarea v-model="reason" maxlength="500" :disabled="saving"></textarea></label><label class="verify"><input type="checkbox" v-model="confirmed" :disabled="saving"> {{decision==='approved'?'مقادیر و مرحله را بررسی کردم. گزارش در گوگل یا سایت تکراری نیست.':'دلیل رد و گزارش را بررسی کردم.'}}</label><button type="submit" :disabled="!confirmed||saving">{{saving?'در حال بررسی…':'ثبت تصمیم مدیر'}}</button><button type="button" class="secondary" :disabled="saving" @click="cancel">لغو</button></form>
 </section></template>
 </main>
</template>
<style scoped>
.review-shell{max-width:860px;margin:auto;padding:20px 12px;color:#24342d;line-height:1.75}.scope,.choices{display:flex;gap:12px;flex-wrap:wrap;align-items:end}.scope label{flex:1;min-width:140px}.card{background:white;border:1px solid #dce5df;border-radius:12px;padding:18px;margin:12px 0}.card h2{margin:0}.card small{font-size:.85rem;color:#355e43}.row{border-top:1px solid #dce5df;padding:10px 0}.row p{margin:4px 0}.row strong{display:block}.decision{border:1px solid #c5d6c9;background:#f0f7f2;border-radius:8px;padding:12px;margin:12px 0}.decision label{display:block;margin:10px 0}.decision .verify{display:flex;gap:8px;align-items:start}.verify input{margin-top:7px}.scope input,.scope select,.decision textarea{display:block;box-sizing:border-box;width:100%;min-height:44px;padding:8px;border:1px solid #bdcfc2;border-radius:6px;font:inherit}.decision textarea{min-height:80px}button{background:#23834b;color:white;border:1px solid #23834b;font:inherit;font-weight:bold;border-radius:6px;padding:10px 14px;min-height:44px;cursor:pointer}button.secondary{color:#1f713e;background:white;border-color:#c5d6c9}button:disabled{opacity:.55;cursor:not-allowed}.error{color:#9e2620}.ok{color:#1f713e}bdi{overflow-wrap:anywhere}
</style>
