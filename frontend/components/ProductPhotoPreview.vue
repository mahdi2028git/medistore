<script setup>
import {computed,ref,onBeforeUnmount} from 'vue'
import {approvedProductPhoto} from '../utils/storefront-product-media.mjs'
const props=defineProps({product:{type:Object,required:true}})
const demo=useRoute().query.mode==='demo'
const canEdit=computed(()=>!demo&&props.product.kind==='gtin')
const mayShow=computed(()=>props.product.visible&&props.product.registration_status==='approved')
const preview=ref(''),busy=ref(false),saving=ref(false),error=ref(''),message=ref('')
const approved=ref(false),removeConfirmed=ref(false),savedUrl=ref(props.product.photo_url||'')
const originalUrl=computed(()=>approvedProductPhoto(props.product.id)||'')
const currentUrl=computed(()=>mayShow.value?(savedUrl.value||originalUrl.value):originalUrl.value)
let latest=0,staged=null
function release(){
 if(preview.value)URL.revokeObjectURL(preview.value)
 preview.value=''
 staged=null
}
function clear(){
 latest++;release();approved.value=false;busy.value=false;error.value=''
}
onBeforeUnmount(clear)
async function select(event){
 const raw=event.target.files?.[0]
 event.target.value=''
 if(!raw)return
 clear()
 const current=latest
 message.value=''
 if(raw.size>5*1024*1024){error.value='حجم عکس باید حداکثر ۵ مگابایت باشد.';return}
 busy.value=true
 let bitmap
 try{
  const bytes=new Uint8Array(await raw.slice(0,12).arrayBuffer())
  const sig=String.fromCharCode(...bytes)
  const valid=(raw.type==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||
   (raw.type==='image/png'&&bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))||
   (raw.type==='image/webp'&&sig.startsWith('RIFF')&&sig.slice(8)==='WEBP')
  if(!valid)throw Error()
  bitmap=await createImageBitmap(raw)
  if(current!==latest)return
  const {width,height}=bitmap
  if(!width||!height||width*height>24000000){error.value='عکس کوچک‌تر از ۲۴ میلیون پیکسل انتخاب کنید.';return}
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d')
  for(const [side,quality] of [[1200,0.84],[1000,0.76],[800,0.7],[640,0.62]]){
   const scale=Math.min(1,side/Math.max(width,height))
   canvas.width=Math.max(1,Math.round(width*scale))
   canvas.height=Math.max(1,Math.round(height*scale))
   context.drawImage(bitmap,0,0,canvas.width,canvas.height)
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality))
   if(current!==latest)return
   if(blob?.type==='image/webp'&&blob.size<=240*1024){
    staged=blob;preview.value=URL.createObjectURL(blob);return
   }
  }
  throw Error()
 }catch{
  if(current===latest)error.value='عکس آماده نشد. یک فایل سالم یا کم‌حجم‌تر انتخاب کنید.'
 }finally{
  bitmap?.close()
  if(current===latest)busy.value=false
 }
}
async function changePhoto(remove){
 if(!canEdit.value||saving.value||busy.value||(remove?!removeConfirmed.value||!savedUrl.value:!approved.value||!staged))return
 const file=staged
 saving.value=true;error.value='';message.value=''
 try{
  const result=await $fetch('/api/admin/product-photo/'+props.product.id,remove?{method:'DELETE'}:{method:'PUT',body:file,headers:{'Content-Type':'image/webp'}})
  savedUrl.value=remove?'':result.photo_url
  props.product.photo_url=savedUrl.value
  removeConfirmed.value=false
  release();approved.value=false
  message.value=remove?(originalUrl.value?'عکس جدید برداشته شد؛ عکس اصلی محصول بازگردانده شد.':'عکس دیگر در فروشگاه نمایش داده نمی‌شود.'):mayShow.value?'عکس ذخیره شد؛ در صفحهٔ محصول و کاتالوگ نمایش داده می‌شود.':'عکس ذخیره شد؛ بعد از قابل‌نمایش شدن کالا در فروشگاه دیده می‌شود.'
 }catch{error.value='تغییر عکس انجام نشد. اتصال و دسترسی مدیریت را بررسی و دوباره تلاش کنید.'}
 finally{saving.value=false}
}
</script>
<template>
 <details class="picture" open>
  <summary>مدیریت عکس محصول</summary>
  <p>{{product.customer?.name||product.name}}</p>
  <p v-if="demo">در پیش‌نمایش آزمایشی، هیچ عکسی در فروشگاه ذخیره نمی‌شود.</p>
  <p v-else-if="!canEdit">ثبت عکس برای مدل‌های کاتالوگ فروشگاه در دسترس است.</p>
  <p v-else>عکس واقعی همین مدل را انتخاب کنید. ذخیرهٔ عکس از ذخیرهٔ مشخصات و قیمت جداست.</p>
  <figure v-if="currentUrl&&!preview"><img :src="currentUrl" :alt="'عکس فعلی '+(product.customer?.name||product.name)" loading="lazy"><figcaption>عکس فعلی محصول</figcaption></figure>
  <label v-if="canEdit">{{preview?'جایگزینی پیش‌نمایش':(currentUrl?'تغییر عکس':'افزودن عکس')}} · حداکثر ۵ مگابایت
   <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy||saving" @change="select">
  </label>
  <p role="alert" v-if="error">{{error}}</p>
  <p role="status" v-if="message">{{message}}</p>
  <p role="status" v-if="busy||saving">{{busy?'در حال آماده‌سازی عکس…':'در حال ذخیرهٔ تغییر…'}}</p>
  <template v-if="preview">
   <img :src="preview" alt="پیش‌نمایش محلی عکس محصول">
   <a v-if="!busy" :href="preview" :download="product.id+'-product.webp'">دریافت فایل آماده‌شده</a>
   <button type="button" class="secondary" :disabled="saving" @click="clear">پاک کردن پیش‌نمایش</button>
   <template v-if="canEdit">
    <label class="confirm"><input type="checkbox" v-model="approved" :disabled="saving"> این عکس واقعیِ همین مدل است و اجازهٔ انتشار آن را داریم.</label>
    <button type="button" :disabled="saving||!approved" @click="changePhoto(false)">ذخیرهٔ عکس برای فروشگاه</button>
   </template>
  </template>
  <template v-if="savedUrl&&canEdit">
   <p>{{mayShow?'عکس ذخیره‌شده برای فروشگاه':'عکس ذخیره شده ولی کالا برای مشتری قابل نمایش نیست.'}}</p>
   <a v-if="mayShow" :href="savedUrl" target="_blank" rel="noopener">مشاهدهٔ عکس ذخیره‌شده</a>
   <label class="confirm"><input type="checkbox" v-model="removeConfirmed" :disabled="saving"> عکس بارگذاری‌شده برداشته شود.</label>
   <button type="button" class="secondary" :disabled="saving||!removeConfirmed" @click="changePhoto(true)">{{originalUrl?'بازگرداندن عکس اصلی':'برداشتن عکس از فروشگاه'}}</button>
  </template>
 </details>
</template>
<style scoped>
.picture{border:1px solid #c5dfde;padding:12px;border-radius:12px;margin-block:14px;overflow-wrap:anywhere}
summary{cursor:pointer;font-weight:bold;min-height:42px}
img{display:block;width:100%;height:210px;object-fit:contain;margin:12px auto}
input[type=file]{display:block;width:100%;max-width:100%;min-width:0}
.confirm{display:flex;align-items:center;gap:8px;margin-block:12px;min-height:44px;text-align:start}
a{display:inline-block;min-height:44px;margin-inline-end:12px;text-decoration:underline}
[role=alert]{color:#952e18}
</style>
