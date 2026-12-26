<script setup>
definePageMeta({layout:'production',path:'/production/cut-formulas',alias:['/dashboard/saba-cut-formulas']})
useHead({title:'فرمول‌های برش صبا',meta:[{name:'robots',content:'noindex,nofollow'}]})
const path='/api/admin/saba-cut-formulas',revision=ref(null),count=ref(null),pending=ref(null),busy=ref(false),message=ref('')
async function refresh(){busy.value=true;try{const r=await $fetch(path,{cache:'no-store',retry:0});revision.value=r.revision;count.value=r.count;message.value=''}catch{revision.value=null;message.value='فقط مدیر برنامه‌ریزی صبا دسترسی دارد.'}finally{busy.value=false}}
onMounted(refresh)
async function select(e){const f=e.target.files?.[0];pending.value=null;if(!f)return;try{if(f.size>750000)throw Error();const v=JSON.parse(await f.text());if(!Array.isArray(v)||!v.length)throw Error();pending.value=v;message.value=v.length+' فرمول برای بررسی آماده است.'}catch{message.value='فایل معتبر نیست.'}}
async function save(){busy.value=true;try{const r=await $fetch(path,{method:'POST',body:{formulas:pending.value,revision:revision.value},retry:0});pending.value=null;count.value=r.count;revision.value=r.revision;message.value='فرمول‌ها به‌طور خصوصی ذخیره شد؛ سند انبار تغییر نکرد.'}catch(e){message.value=e.data?.message||'ذخیره نشد.'}finally{busy.value=false}}
</script><template><main dir="rtl"><NuxtLink to="/production/daily-report">بازگشت به فرم</NuxtLink><h1>مدیریت خصوصی فرمول‌های برش</h1><p role="status">{{message}}</p><template v-if="revision!==null"><p>تعداد فرمول‌های بارگذاری‌شده: {{count}}</p><p>فایل فرمول‌های تأییدشده را برای جایگزینی نسخه فعلی انتخاب کنید. هیچ موجودی تغییر نمی‌کند.</p><input type="file" accept=".json,application/json" @change="select"><button :disabled="!pending||busy" @click="save">ذخیره نسخه فرمول‌ها</button></template></main></template>
<style scoped>main{max-width:640px;margin:auto;padding:1rem}button{padding:.8rem;margin:.5rem;background:#087e83;color:white}</style>
