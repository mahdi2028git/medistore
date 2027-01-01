<script setup>
const props = defineProps({kind:{type:String,required:true}})
const pages = {
  about: {title:'درباره ما',path:'/about',description:'مدیتوس، فروشگاه محصولات توسعه تجهیز صبا در حوزه پوشاک پزشکی و منسوجات بیمارستانی.'},
  services: {title:'خدمات مدیتوس',path:'/services',description:'مشاهده کاتالوگ، استعلام قیمت، درخواست خرید سازمانی و پیگیری درخواست در مدیتوس.'},
  contact: {title:'تماس با ما',path:'/contact-us',description:'شماره تماس و نشانی مدیتوس برای استعلام محصولات، سفارش سازمانی و پشتیبانی.'}
}
const page = pages[props.kind]
useSeoMeta({title:page.title+' | مدیتوس',description:page.description,ogTitle:page.title+' | مدیتوس',ogSiteName:'مدیتوس',ogDescription:page.description})
useHead({link:[{rel:'canonical',href:'https://meditoos.ir'+page.path}]})
</script>

<template>
  <div class="info-wrap" dir="rtl">
    <nav class="info-nav" aria-label="راهنمای مدیتوس">
      <a href="/" class="info-brand">مدیتوس</a>
      <a href="/#catalog">محصولات</a>
      <a v-for="item in pages" :key="item.path" :href="item.path" :aria-current="item.path===page.path?'page':undefined">{{item.title}}</a>
    </nav>
    <main class="info-main">
      <p class="eyebrow">مدیتوس | توسعه تجهیز صبا</p>
      <h1>{{page.title}}</h1>
      <p class="lead">{{page.description}}</p>
      <template v-if="kind==='about'">
        <h2>زمینهٔ فعالیت</h2>
        <p>در مدیتوس می‌توانید محصولات توسعه تجهیز صبا، از جمله گان و ست بیمار، اسکراب پزشکی، شان، ملحفه و روبالشتی را بررسی کنید. مشخصات هر مدل در صفحهٔ همان کالا آمده است.</p>
        <h2>برای مراکز درمانی و خریداران سازمانی</h2>
        <p>مدل و تعداد موردنیاز را در درخواست خرید ثبت کنید. موجودی، قیمت نهایی و زمان تحویل پس از بررسی درخواست اعلام می‌شود.</p>
        <a class="info-cta" href="/services">مشاهدهٔ خدمات</a>
      </template>
      <template v-else-if="kind==='services'">
        <ol class="service-list">
          <li><h2>بررسی و مقایسهٔ محصولات</h2><p>مدل، اندازه و مشخصات پوشاک و منسوجات را در <a href="/#catalog">کاتالوگ</a> ببینید.</p></li>
          <li><h2>استعلام و درخواست خرید</h2><p>کالا و تعداد را در سبد وارد کنید و درخواست خرید یا پیش‌فاکتور را ثبت کنید. ثبت درخواست به معنی پرداخت یا رزرو قطعی موجودی نیست.</p></li>
          <li><h2>خرید عمده و همکاری فروش</h2><p>تعدادهای پیشنهادی استعلام، هماهنگی نمونه و شرایط همکاری را در <a href="/wholesale">صفحه خرید عمده</a> بررسی کنید.</p></li>
          <li><h2>پیگیری درخواست و پشتیبانی</h2><p>در <a href="/orders">بخش پیگیری درخواست</a> وضعیت درخواست را ببینید یا برای هماهنگی با <a href="/contact-us">پشتیبانی</a> تماس بگیرید.</p></li>
        </ol>
        <a class="info-cta" href="/#catalog">رفتن به کاتالوگ</a>
      </template>
      <template v-else>
        <h2>شماره تماس فروشگاه و پشتیبانی</h2>
        <p>برای استعلام قیمت و موجودی، هماهنگی خرید سازمانی یا پیگیری درخواست، با مدیتوس در تماس باشید.</p>
        <p><a class="info-cta" href="tel:+982191015246"><bdi dir="ltr">02191015246</bdi></a></p>
        <h2>نشانی</h2>
        <address>تهران، احمدآباد مستوفی، حسن‌آباد خالصه، خیابان شقایق، کوچه سایه، پلاک <bdi dir="ltr">۷/۳</bdi><br>کد پستی: ۳۳۱۳۱۹۳۴۱۹</address>
        <p><a href="/contact">فرم تماس با پشتیبانی</a></p>
      </template>
    </main>
  </div>
</template>

<style scoped>
.info-wrap{max-width:70rem;margin:auto;padding:1.2rem clamp(1rem,4vw,2.4rem) 4rem;color:#153332}
.info-nav{display:flex;flex-wrap:wrap;gap:.45rem 1.15rem;align-items:center;padding:1rem 0;border-bottom:1px solid #d5e5e3}
.info-nav a{color:#155652;font-weight:650;text-decoration:none;padding:.25rem 0}
.info-nav a[aria-current=page]{text-decoration:underline;text-underline-offset:.35em}
.info-brand{font-size:1.25rem}
.info-main{max-width:44rem;margin:clamp(1.5rem,5vw,3rem) 0;background:#fff;border:1px solid #deebe9;border-radius:1.1rem;padding:clamp(1.15rem,4vw,2.6rem);line-height:1.95}
.info-main h1{font-size:clamp(1.6rem,5vw,2.5rem);margin:.1rem 0 .45rem}
.info-main h2{font-size:1.12rem;margin:1.3rem 0 .3rem}
.lead{font-size:1.06rem;margin:.5rem 0 1.3rem}
.eyebrow{font-weight:700;color:#126761;margin:0}
.info-main address{font-style:normal}.info-main a{color:#096662}
.info-main .info-cta{display:inline-block;background:#08756e;color:white;border-radius:.65rem;padding:.45rem .95rem;text-decoration:none;font-weight:700;margin-top:.25rem}
.service-list{padding-inline-start:1.25rem}
</style>
