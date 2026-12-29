<script setup>
import {computed,ref,onMounted,onBeforeUnmount} from 'vue'
const props=defineProps({kind:{type:String,required:true},source:{type:Object,required:true},allowed:{type:Array,required:true},disabled:Boolean,loadSource:Function})
const opened=ref(false),busy=ref(false),pass=ref(''),confirmation=ref(''),notice=ref(''),available=ref(false),blocked=ref(false)
const REVISION='saba:production:saved-view:v1:revision'
const label=computed(()=>props.kind==='reports'?'گزارش‌های ثبت‌شده':'برنامه ثبت‌شده')
function clear(){pass.value='';confirmation.value='';opened.value=false}
function onStorage(e){if(e.key===null||e.key===REVISION){clear();blocked.value=true;notice.value='نشست یا نسخه ذخیره‌شده تغییر کرده است. صفحه را دوباره باز کنید.'}}
onMounted(()=>{available.value=!!window.crypto?.subtle&&'serviceWorker' in navigator&&!!window.caches;window.addEventListener('storage',onStorage)})
onBeforeUnmount(()=>{clear();window.removeEventListener('storage',onStorage)})
async function save(){
 if(busy.value||props.disabled||blocked.value||!pass.value||pass.value!==confirmation.value)return
 const password=pass.value,kind=props.kind
 pass.value='';confirmation.value='';busy.value=true;notice.value=''
 try{
  // Static module is the same code used by the local read-only viewer.
  const module=await import(/* @vite-ignore */ new URL('/saba-saved-production-v1.mjs',location.origin).href)
  if(!module.passwordOK(password))throw Error('password')
  const rev=module.readRevocation()
  const select=props.kind==='plan'?String(props.source.shop):String(props.source.selectedShop||props.allowed[0]||'')
  // Recheck the live scope before copying private data onto this device.
  const access=await $fetch('/api/planning/saba-internal-calendar',{query:{access:'1',...(['1','2'].includes(select)?{workshop:select}:{})},cache:'no-store',retry:0})
  const allowed=Array.isArray(access?.allowed)?access.allowed:[]
  if(!allowed.length||props.allowed.some(w=>!allowed.includes(String(w))))throw Error('scope')
  const source=props.loadSource?await props.loadSource():props.source
  if(blocked.value||props.disabled||kind!==props.kind)throw Error('locked')
  const snapshot=kind==='plan'?module.planSnapshot(source,allowed):module.reportsSnapshot(source,allowed)
  await module.prepareViewer()
  if(blocked.value||props.disabled)throw Error('locked')
  await module.saveSnapshot(snapshot,password,localStorage,rev)
  clear()
  notice.value='نسخه رمزدار روی همین دستگاه ذخیره شد؛ فقط مشاهده. '+(kind==='reports'?'پوشش: صفحه '+snapshot.firstPage+' تا '+snapshot.lastPage+' از '+snapshot.pageCount+'.':snapshot.month+' · کارگاه '+snapshot.workshops[0]+'.')
 }catch(e){notice.value=e?.message==='password'?'رمز باید دست‌کم ۱۶ نویسه و ۱۰ نویسه متفاوت داشته باشد.':e?.message==='empty'?'اطلاعات ثبت‌شده‌ای برای ذخیره در این بخش نیست.':e?.message==='limit'?'اندازه نسخه زیاد است. بازه کوچک‌تری انتخاب کنید.':'ذخیره نسخه ممکن نشد. اتصال، دسترسی یا فضای دستگاه را بررسی کنید.'}
 finally{busy.value=false}
}
</script>
<template>
 <section class="saved-view-control" aria-label="نسخه ذخیره‌شده">
  <button type="button" class="saved-trigger" :disabled="disabled||busy||blocked||!available" @click="opened=!opened">{{opened?'بستن':'ذخیره برای مشاهده بعدی'}}</button>
  <a v-if="available" href="/saba-saved-production.html">باز کردن نسخه ذخیره‌شده</a>
  <p v-if="!available" class="saved-muted">نگهداری نسخه رمزدار در این مرورگر در دسترس نیست.</p>
  <div v-if="opened" class="saved-fields">
   <p>{{label}} فقط برای مشاهده بعدی، روی همین دستگاه رمزدار می‌ماند. نسخه قبلی این بخش جایگزین می‌شود. هیچ داده‌ای از این نسخه ثبت یا ارسال نخواهد شد.</p>
   <p v-if="kind==='reports'" class="saved-muted">فقط گزارش‌های ثبت‌شده یا تأییدشده در بازه و کارگاه انتخابی؛ حداکثر ۱۰ صفحه.</p>
   <p class="saved-muted">رمز جداگانه و طولانی (حداقل ۱۶ نویسه) انتخاب کنید؛ رمز حساب را استفاده نکنید. بازیابی رمز ممکن نیست.</p>
   <label>رمز نسخه <input v-model="pass" type="password" maxlength="256" minlength="16" autocomplete="off" spellcheck="false" :disabled="busy"></label>
   <label>تکرار رمز <input v-model="confirmation" type="password" maxlength="256" minlength="16" autocomplete="off" spellcheck="false" :disabled="busy"></label>
   <div class="saved-actions"><button type="button" :disabled="busy||disabled||blocked||pass.length<16||pass!==confirmation" @click="save">{{busy?'در حال ذخیره…':'ذخیره رمزدار نسخه'}}</button><button type="button" :disabled="busy" @click="clear">انصراف</button></div>
  </div>
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.saved-view-control{border:1px solid #d5e5e0;border-radius:12px;padding:12px;margin:12px 0;background:#f8fbfa;color:#193e38;display:grid;gap:8px}.saved-view-control button{font:inherit;min-height:44px;padding:8px 12px;border:1px solid #91b9b1;border-radius:8px;background:white;color:#17594c;cursor:pointer;width:fit-content}.saved-view-control button:disabled{opacity:.5;cursor:default}.saved-view-control a{color:#17665b;text-decoration:underline;width:fit-content}.saved-fields{display:grid;gap:10px}.saved-fields label{display:grid;gap:5px;font-weight:600}.saved-fields input{font:inherit;min-height:44px;border:1px solid #a6c4bd;border-radius:8px;padding:8px;max-width:480px}.saved-fields p,.saved-view-control p{margin:0}.saved-muted{font-size:.87rem;color:#486b63}.saved-actions{display:flex;flex-wrap:wrap;gap:8px}
</style>
