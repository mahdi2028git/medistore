<script setup>
import {customerRelease} from '../utils/customer-app-release.js'
useHead({title:'دریافت برنامه‌ها | مدی‌طوس',meta:[{name:'robots',content:'noindex, nofollow'}]})
const prompt=shallowRef(null),installed=ref(false),message=ref(''),checking=ref(true),admin=ref(false),productionAdmin=ref(false)
const remember=e=>{e.preventDefault();prompt.value=e}
const done=()=>{installed.value=true;prompt.value=null}
onMounted(async()=>{
 installed.value=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
 window.addEventListener('beforeinstallprompt',remember);window.addEventListener('appinstalled',done)
 const [a,p]=await Promise.allSettled([$fetch('/api/admin/session',{retry:0,cache:'no-store'}),$fetch('/api/planning/saba-internal-calendar',{query:{access:'1'},retry:0,cache:'no-store'})])
 admin.value=a.status==='fulfilled'&&a.value?.role==='admin'
 productionAdmin.value=p.status==='fulfilled'&&p.value?.admin===true&&p.value?.manager===true
 checking.value=false
})
onBeforeUnmount(()=>{if(import.meta.client){window.removeEventListener('beforeinstallprompt',remember);window.removeEventListener('appinstalled',done)}})
async function install(){
 if(!prompt.value){message.value='در منوی مرورگر، «نصب برنامه» یا «افزودن به صفحه اصلی» را انتخاب کنید. در آیفون از منوی اشتراک‌گذاری، Add to Home Screen را بزنید.';return}
 const p=prompt.value;prompt.value=null
 try{await p.prompt();await p.userChoice}catch{message.value='از منوی مرورگر، نصب برنامه را انتخاب کنید.'}
}
</script>
<template>
 <main class="downloads-page" dir="rtl">
  <header class="download-head"><a href="/" class="download-brand"><img src="/meditoos-icon-192.png" width="48" height="48" alt=""><span>مدی‌طوس</span></a><a href="/">بازگشت به فروشگاه</a></header>
  <div class="download-intro"><h1>دریافت برنامه‌ها</h1><p>برنامه مورد نیاز خود را انتخاب کنید.</p></div>
  <div class="download-grid">
   <article class="download-card"><span class="tag">مشتریان</span><h2>مدی‌طوس</h2><p>فروشگاه، محصولات، سفارش و پیگیری خرید</p><div v-if="customerRelease" class="download-actions"><a class="action" :href="customerRelease.url" :download="customerRelease.filename">دریافت نسخه اندروید</a></div><div v-else class="download-actions"><button v-if="!installed" class="action" @click="install">نصب نسخه وب</button><a v-else class="action" href="/">باز کردن فروشگاه</a><small>نسخه رسمی اندروید هنوز منتشر نشده است.</small></div><p v-if="message" role="status" class="hint">{{message}}</p></article>
   <article class="download-card"><span class="tag internal">کارگاه‌ها</span><h2>تولیدیار صبا</h2><p>ثبت تولید روزانه و محاسبه مواد مصرفی کارگاه</p><div class="download-actions"><a v-if="productionAdmin" class="action" href="/api/admin/saba-workshop-apk">دریافت اپ تولید کارگاه‌ها</a><template v-else><span v-if="checking" role="status">بررسی دسترسی…</span><a v-else class="action" href="/panel-login">ورود به پنل</a><small>دانلود برنامه داخلی توسط مدیر سیستم انجام می‌شود.</small></template><a href="/production/report-entry">باز کردن تقویم ثبت تولید</a></div></article>
   <article class="download-card"><span class="tag internal">نسخه آزمایشی</span><h2>ماشین حساب تولید صبا</h2><p>برآورد آفلاین مواد، طاقه و تعداد تولید</p><div class="download-actions"><a v-if="admin" class="action" href="/api/admin/android-test-apps">دریافت بسته آزمایشی</a><a v-else-if="!checking" class="action" href="/panel-login">ورود به پنل</a><span v-else role="status">بررسی دسترسی…</span><small>فایل آزمایشی فقط برای مدیر سیستم.</small></div></article>
   <article class="download-card"><span class="tag internal">نسخه آزمایشی</span><h2>مدی‌طوس آزمایشی</h2><p>نسخه اولیه اندروید فروشگاه</p><div class="download-actions"><a v-if="admin" class="action" href="/api/admin/android-test-apps">دریافت بسته آزمایشی</a><a v-else-if="!checking" class="action" href="/panel-login">ورود به پنل</a><span v-else role="status">بررسی دسترسی…</span><small>نسخه آزمایشی برای انتشار عمومی نیست.</small></div></article>
  </div>
 </main>
</template>
<style scoped>
.downloads-page{max-width:1000px;margin:auto;padding:20px 18px 48px;box-sizing:border-box;color:#16443f}.download-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:4px 0 22px;border-bottom:1px solid #dce8e7}.download-brand{display:flex;align-items:center;gap:10px;font-size:1.2rem;font-weight:800}.download-brand img{border-radius:11px}.download-intro{margin:30px 0 22px}.download-intro h1{font-size:clamp(1.6rem,4vw,2.1rem);margin:0 0 8px}.download-intro p{color:#59716e}.download-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.download-card{background:#fff;border:1px solid #dce8e7;border-radius:20px;padding:24px;min-width:0;box-shadow:0 5px 18px #204a4210;display:flex;flex-direction:column;align-items:flex-start}.download-card h2{margin:15px 0 8px;font-size:1.3rem}.download-card p{color:#536c68;line-height:1.85;margin:0 0 18px}.tag{border-radius:30px;background:#d8f6ec;color:#17694f;padding:5px 12px;font-size:.8rem;font-weight:700}.tag.internal{background:#e8eef4;color:#40566a}.download-actions{margin-top:auto;display:flex;flex-direction:column;gap:10px;align-items:flex-start;width:100%}.action{font:inherit;font-weight:700;color:white;background:#087d79;padding:12px 18px;border:0;border-radius:11px;text-align:center;max-width:100%;box-sizing:border-box;cursor:pointer;text-decoration:none}.download-actions small{color:#627773;line-height:1.6}.download-card .hint{margin-top:12px;margin-bottom:0;font-size:.9rem}.download-head a{color:inherit;text-decoration:none}@media(max-width:620px){.downloads-page{padding:14px 12px 36px}.download-grid{grid-template-columns:1fr;gap:12px}.download-card{padding:18px}.action{width:100%;min-height:44px}.download-head a{font-size:.9rem}}
</style>
