<script setup>
import {ref,onBeforeUnmount} from 'vue'
import {localReportReference} from '../shared/saba-local-report-image.mjs'
const input=ref(null),preview=ref(''),error=ref('')
const reference=localReportReference(file=>URL.createObjectURL(file),url=>URL.revokeObjectURL(url))
function clear(){reference.clear();preview.value='';error.value='';if(input.value)input.value.value=''}
function change(event){
 error.value='';try{preview.value=reference.select(event.target.files?.[0])??'';if(!preview.value){error.value='تصویر JPG، PNG یا WebP تا ۸ مگابایت انتخاب کنید.';event.target.value=''}}catch{clear();error.value='تصویر قابل نمایش نیست.'}
}
function failed(){clear();error.value='تصویر قابل نمایش نیست.'}
onBeforeUnmount(()=>reference.clear())
</script>
<template>
 <details class="reference-photo">
  <summary>تصویر کمکی (اختیاری)</summary>
  <p>برای خواندن فرم و ورود دستی اعداد، تصویر را انتخاب کنید. فقط در همین مرورگر نمایش داده می‌شود و به سرور ارسال یا ذخیره نمی‌شود.</p>
  <label for="report-reference-photo">انتخاب تصویر<input id="report-reference-photo" ref="input" type="file" accept="image/jpeg,image/png,image/webp" @change="change"></label>
  <p v-if="error" role="alert" class="photo-error">{{error}}</p>
  <template v-if="preview"><img :src="preview" alt="تصویر کمکی انتخاب‌شده برای ورود دستی گزارش" @error="failed"><button type="button" @click="clear">برداشتن تصویر</button></template>
 </details>
</template>
<style scoped>
.reference-photo{margin:0 0 12px;border:1px solid #dce5df;border-radius:10px;padding:12px;background:white}.reference-photo summary{font-weight:700;color:#1f713e;cursor:pointer;min-height:44px;display:flex;align-items:center}.reference-photo p{font-size:.87rem;color:#355e43;margin:6px 0}.reference-photo label{display:grid;gap:6px}.reference-photo input{font:inherit;max-width:100%;min-height:44px}.reference-photo img{display:block;width:auto;max-width:100%;max-height:340px;object-fit:contain;margin:10px auto}.reference-photo button{min-height:44px;border:1px solid #b9d1c9;background:white;color:#24342d;border-radius:6px;padding:8px;font:inherit}.reference-photo .photo-error{color:#9e2620}
</style>
