<script setup>
import {computed,ref} from 'vue'
import {WHOLESALE_TIERS,wholesaleProducts,wholesaleLink,wholesaleSource} from '../shared/storefront-wholesale.mjs'

const route=useRoute()
useSeoMeta({title:'خرید عمده پوشاک پزشکی | مدیتوس',description:'استعلام خرید عمده گان، ست بیمار، شان، ملحفه و روبالشی مدیتوس برای مراکز درمانی و شرکت‌های پخش؛ درخواست قیمت، هماهنگی نمونه و همکاری فروش.',ogTitle:'خرید عمده محصولات مدیتوس',ogDescription:'استعلام قیمت و زمان تحویل برای سفارش سازمانی و همکاری فروش.'})
useHead({link:[{rel:'canonical',href:'https://meditoos.ir/wholesale'}],meta:[{name:'referrer',content:'strict-origin-when-cross-origin'}]})
const {data,error,status,refresh}=await useFetch('/api/products',{key:'wholesale-public-catalog',default:()=>[],retry:0})
const products=computed(()=>wholesaleProducts(data.value))
const selected=ref('')
const product=computed(()=>products.value.find(p=>String(p.id)===selected.value)??null)
const source=computed(()=>wholesaleSource(route.query.source))
const orderLink=quantity=>product.value?wholesaleLink(product.value.id,quantity,source.value):'/production-order'
const generalLink=computed(()=>'/production-order?wholesale=1'+(source.value?'&source='+source.value:''))
const fa=new Intl.NumberFormat('fa-IR')
</script>

<template>
 <main class="wholesale" dir="rtl">
  <nav aria-label="مدیتوس" class="nav">
   <a href="/" class="brand-link"><img src="/meditoos-icon.png" alt="" width="40" height="40"><strong>مدیتوس</strong></a>
   <a href="/?catalog=all#catalog">کاتالوگ کامل</a><a href="/contact-us">تماس با فروش</a>
  </nav>
  <header class="hero">
   <p class="kicker">توسعه تجهیز صبا · مدیتوس</p>
   <h1>خرید عمده پوشاک پزشکی</h1>
   <p>برای بیمارستان‌ها، مراکز درمانی، فروشگاه‌های تجهیزات پزشکی و شرکت‌های پخش. کالای موردنیاز و تعداد را انتخاب کنید تا واحد بازرگانی قیمت، امکان تأمین و موعد تحویل را بررسی کند.</p>
   <a class="primary" href="#quote">استعلام قیمت عمده</a>
   <a class="outline" href="tel:+982191015246">تماس با فروش <bdi dir="ltr">02191015246</bdi></a>
  </header>
  <section class="card" id="quote">
   <h2>استعلام قیمت بر اساس تعداد</h2>
   <p>یکی از محصولات فعال را انتخاب کنید. تعدادهای زیر برای استعلام هستند؛ قیمت و تخفیف قطعی یا موجودی تضمین‌شده محسوب نمی‌شوند.</p>
   <p v-if="status==='pending'" role="status">دریافت فهرست محصولات…</p>
   <p v-else-if="error" role="alert">فهرست موقتاً در دسترس نیست. <button @click="refresh()">تلاش مجدد</button></p>
   <template v-else-if="products.length">
    <label for="wholesale-product">نام محصول</label>
    <select id="wholesale-product" v-model="selected">
      <option value="" disabled>انتخاب کالا</option>
      <option v-for="p in products" :key="p.id" :value="String(p.id)">{{p.name}}</option>
    </select>
    <div v-if="product" class="chosen"><strong>{{product.name}}</strong> · واحد سفارش: {{product.unit}} <a :href="'/products/'+product.id">مشاهده مشخصات</a></div>
    <div class="tiers" aria-label="تعداد سفارش برای استعلام">
      <template v-for="quantity in WHOLESALE_TIERS" :key="quantity">
       <a v-if="product" :href="orderLink(quantity)" class="tier"><strong>{{fa.format(quantity)}}</strong><span>{{product.unit}} · استعلام قیمت</span></a>
       <div v-else class="tier inactive" aria-disabled="true"><strong>{{fa.format(quantity)}}</strong><span>انتخاب تعداد</span></div>
      </template>
    </div>
    <p class="hint">در فرم بعد می‌توانید تعداد و مشخصات را اصلاح کنید، کالاهای دیگر اضافه کنید، موعد موردنیاز را بنویسید و درخواست را ثبت کنید. هیچ سفارشی خودکار ثبت نمی‌شود.</p>
   </template>
   <p v-else>در حال حاضر کالای فعال برای این درخواست دریافت نشده است.</p>
   <a class="secondary" :href="generalLink">فرم عمومی درخواست خرید سازمانی</a>
  </section>
  <section class="two">
   <article class="card">
    <h2>درخواست نمونه</h2>
    <p>برای بررسی شرایط دریافت نمونه، مدل و تعداد موردنیاز را با واحد فروش هماهنگ کنید. ارسال رایگان یا موجود بودن نمونه از پیش تأیید نشده است.</p>
    <a class="secondary" href="tel:+982191015246">هماهنگی نمونه با فروش</a>
   </article>
   <article class="card">
    <h2>همکاری فروش و نمایندگی</h2>
    <p>اگر پخش‌کننده یا فروشگاه تجهیزات پزشکی هستید، برای بررسی منطقه فعالیت، حجم خرید و شرایط همکاری مستقیماً با واحد بازرگانی تماس بگیرید. ثبت نمایندگی منوط به تأیید شرکت است.</p>
    <a class="secondary" href="tel:+982191015246">استعلام شرایط همکاری</a>
   </article>
  </section>
  <section class="card guide">
    <h2>مراحل خرید عمده</h2>
    <ol><li>انتخاب مدل و تعداد محصولات فعال کاتالوگ</li><li>ثبت درخواست استعلام و زمان موردنیاز</li><li>بررسی قیمت، ظرفیت و زمان تحویل توسط بازرگانی</li><li>هماهنگی نهایی سفارش و صدور پیش‌فاکتور معتبر</li></ol>
    <p>ثبت درخواست به معنی پرداخت، فروش قطعی یا رزرو موجودی نیست.</p>
  </section>
  <footer><a href="/">فروشگاه مدیتوس</a><a href="/services">خدمات</a><a href="/contact-us">اطلاعات تماس</a></footer>
 </main>
</template>

<style scoped>
.wholesale{max-width:69rem;padding:1rem clamp(.75rem,4vw,2.5rem) 3rem;margin:auto;color:#183b3c;line-height:1.85;box-sizing:border-box}.nav,.wholesale footer{display:flex;align-items:center;gap:.8rem 1.25rem;flex-wrap:wrap;padding:.7rem 0}.nav a,.wholesale footer a{color:#0c6662;font-weight:650;text-decoration:none}.brand-link{display:inline-flex;gap:.45rem;align-items:center;margin-inline-end:auto;font-size:1.15rem}.hero{background:#e9f6f3;border:1px solid #c9e5df;border-radius:1.25rem;padding:clamp(1.2rem,4vw,2.7rem);margin:.8rem 0 1rem}.hero h1{margin:.1rem 0 .45rem;font-size:clamp(1.7rem,5vw,2.8rem)}.hero p{max-width:47rem;margin:.35rem 0 1rem}.kicker{font-weight:700;color:#086d63}.primary,.outline,.secondary,.tier{display:inline-flex;box-sizing:border-box;align-items:center;justify-content:center;min-height:46px;border-radius:.7rem;font-weight:700;text-decoration:none;text-align:center;padding:.55rem 1rem}.primary{background:#08756e;color:white}.outline,.secondary{background:white;border:1px solid #b4d6d0;color:#096861}.hero a{margin:.3rem .15rem .3rem 0;gap:.35rem;flex-wrap:wrap}.card{border:1px solid #dce9e6;border-radius:1rem;background:white;padding:clamp(1rem,3vw,1.7rem);margin:1rem 0}.card h2{font-size:1.22rem;margin:0 0 .5rem}.card p{margin:.4rem 0 .9rem}.card label{display:block;font-weight:700;margin:.7rem 0 .35rem}.card select{width:100%;min-height:46px;background:#fff;color:#183b3c;border:1px solid #b4d6d0;border-radius:.65rem;padding:.5rem;font:inherit;font-size:16px}.chosen{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin:.75rem 0}.chosen a{color:#08685f}.tiers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.65rem;margin:1rem 0}.tier{flex-direction:column;background:#e8f6f3;border:1px solid #b6d9d1;color:#086b60}.tier strong{font-size:1.35rem}.tier span{font-size:.85rem}.inactive{background:#f3f7f7;color:#5c7575;border-color:#e1e9e8}.hint{font-size:.9rem;color:#4f6869}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.two .card{margin:0}.guide ol{padding-inline-start:1.3rem}.wholesale a:focus-visible,.wholesale select:focus-visible,.wholesale button:focus-visible{outline:2px solid #066c63;outline-offset:3px}.wholesale footer{justify-content:center;border-top:1px solid #dce9e6}.card button{font:inherit;min-height:44px;border-radius:.5rem;border:1px solid #b4d6d0;background:white;color:#096861}@media(max-width:620px){.tiers{grid-template-columns:repeat(2,minmax(0,1fr))}.two{grid-template-columns:1fr}.hero .primary,.hero .outline{width:100%}.nav{gap:.4rem .8rem}}
</style>
