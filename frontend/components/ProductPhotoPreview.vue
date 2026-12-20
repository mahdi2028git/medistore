<script setup>
import {ref,onBeforeUnmount} from 'vue'
defineProps({product:{type:Object,required:true}})
const preview=ref(''),busy=ref(false),error=ref('')
let latest=0
function release(){
 if(preview.value)URL.revokeObjectURL(preview.value)
 preview.value=''
}
function clear(){
 latest++;release();busy.value=false;error.value=''
}
onBeforeUnmount(clear)
async function select(event){
 const file=event.target.files?.[0]
 event.target.value=''
 if(!file)return
 const current=++latest
 error.value=''
 if(file.size>5*1024*1024){error.value='حجم عکس باید حداکثر ۵ مگابایت باشد.';return}
 busy.value=true
 let bitmap
 try{
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const sig=String.fromCharCode(...bytes)
  const valid=(file.type==='image/jpeg'&&sig.startsWith('\xff\xd8\xff'))||
   (file.type==='image/png'&&sig.startsWith('\x89PNG\r\n\x1a\n'))||
   (file.type==='image/webp'&&sig.startsWith('RIFF')&&sig.slice(8)==='WEBP')
  if(!valid)throw Error()
  bitmap=await createImageBitmap(file)
  if(current!==latest)return
  const {width,height}=bitmap
  if(!width||!height||width*height>24000000){error.value='عکس کوچک‌تر از ۲۴ میلیون پیکسل انتخاب کنید.';return}
  const scale=Math.min(1,1600/Math.max(width,height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*scale))
  canvas.height=Math.max(1,Math.round(height*scale))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.92))
  if(current!==latest)return
  if(!blob||blob.type!=='image/webp')throw Error()
  release()
  preview.value=URL.createObjectURL(blob)
 }catch{
  if(current===latest)error.value='عکس خوانده نشد. یک فایل سالم JPG، PNG یا WebP انتخاب کنید.'
 }finally{
  bitmap?.close()
  if(current===latest)busy.value=false
 }
}
</script>
<template>
 <details class="picture">
  <summary>عکس محصول · آماده‌سازی روی دستگاه</summary>
  <p>{{product.customer?.name||product.name}} · کد {{product.id}}</p>
  <p>انتخاب عکس فقط برای پیش‌نمایش و دریافت فایل است. «ذخیره تغییرات» عکس را در فروشگاه منتشر نمی‌کند.</p>
  <label>{{preview?'جایگزینی پیش‌نمایش':'انتخاب عکس'}} · حداکثر ۵ مگابایت
   <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="select">
  </label>
  <p role="alert" v-if="error">{{error}}</p>
  <p role="status" v-if="busy">در حال آماده‌سازی عکس…</p>
  <template v-if="preview">
   <img :src="preview" alt="پیش‌نمایش محلی عکس محصول">
   <a v-if="!busy" :href="preview" :download="product.id+'-product.webp'">دریافت عکس با کد کالا</a>
   <button type="button" class="secondary" @click="clear">پاک کردن پیش‌نمایش</button>
  </template>
 </details>
</template>
<style scoped>
.picture{border:1px solid #c5dfde;padding:12px;border-radius:12px;margin-block:14px;overflow-wrap:anywhere}
summary{cursor:pointer;font-weight:bold;min-height:42px}
img{display:block;width:100%;height:210px;object-fit:contain;margin:12px auto}
input{display:block;width:100%;max-width:100%;min-width:0}
a{display:inline-block;min-height:44px;margin-inline-end:12px;text-decoration:underline}
[role=alert]{color:#952e18}
</style>