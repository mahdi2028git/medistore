<template>
<main dir="rtl" class="stamp"><h1>مهر فاکتور مدی‌طوس</h1><p>فایل‌ها در مرورگر پردازش می‌شوند و به سرور ارسال نمی‌شوند.</p>
<label>فاکتور PDF <input type="file" accept="application/pdf,.pdf" @change="pdf=$event.target.files[0]"/></label>
<label>تصویر مهر PNG یا JPG <input type="file" accept="image/png,image/jpeg" @change="pick"/></label>
<img v-if="preview" :src="preview" alt="پیش‌نمایش مهر" width="140"/>
<label>عرض مهر (میلی‌متر) <input v-model.number="width" type="number" min="10" max="150"/></label>
<label>فاصله از چپ (میلی‌متر) <input v-model.number="left" type="number" min="0"/></label>
<label>فاصله از پایین (میلی‌متر) <input v-model.number="bottom" type="number" min="0"/></label>
<label><input type="checkbox" v-model="all"/> مهر روی همه صفحات</label>
<button :disabled="!pdf || !stamp || busy" @click="apply">دریافت فاکتور مهرشده</button><p role="status">{{status}}</p></main>
</template>
<script setup>
import {ref,onBeforeUnmount} from 'vue'
const pdf=ref(null),stamp=ref(null),preview=ref(''),width=ref(45),left=ref(15),bottom=ref(15),all=ref(false),busy=ref(false),status=ref('')
function pick(e){if(preview.value)URL.revokeObjectURL(preview.value);stamp.value=e.target.files[0]||null;preview.value=stamp.value?URL.createObjectURL(stamp.value):''}
onBeforeUnmount(()=>{if(preview.value)URL.revokeObjectURL(preview.value)})
async function apply(){busy.value=true;status.value='در حال پردازش...';try{
const lib=await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm')
const doc=await lib.PDFDocument.load(await pdf.value.arrayBuffer())
const bytes=await stamp.value.arrayBuffer()
const img=stamp.value.type==='image/png'?await doc.embedPng(bytes):await doc.embedJpg(bytes)
const mm=72/25.4,w=width.value*mm,h=w*img.height/img.width,x=left.value*mm,y=bottom.value*mm
if(![w,h,x,y].every(Number.isFinite)||w<=0||x<0||y<0)throw Error('اندازه یا محل مهر نامعتبر است')
const pages=doc.getPages();for(const p of (all.value?pages:pages.slice(-1))){if(p.getRotation().angle%360!==0)throw Error('صفحه چرخیده پشتیبانی نمی‌شود');if(x+w>p.getWidth()||y+h>p.getHeight())throw Error('مهر خارج از محدوده صفحه است');p.drawImage(img,{x,y,width:w,height:h})}
const url=URL.createObjectURL(new Blob([await doc.save()],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=pdf.value.name.replace(/\.pdf$/i,'')+'-stamped.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status.value='فاکتور مهرشده آماده شد.'
}catch(e){status.value='خطا: '+e.message}finally{busy.value=false}}
</script>
<style scoped>
.stamp{max-width:640px;margin:40px auto;padding:24px;font-family:inherit}.stamp label{display:block;margin:18px 0}.stamp input:not([type=checkbox]){display:block;max-width:100%;margin-top:8px;padding:8px}.stamp button{background:#087c76;color:white;border:0;border-radius:8px;padding:14px 22px;cursor:pointer}.stamp button:disabled{opacity:.5}
</style>