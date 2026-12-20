<script setup>
import {ref} from 'vue'
import {prepareImport} from '../shared/saba-import.mjs'
const props=defineProps(['form','catalog','locked'])
const emit=defineEmits(['apply'])
const preview=ref(null),busy=ref(false),final=ref(false),notice=ref('')
let before
async function read(e){
 const file=e.target.files[0]
 e.target.value=''
 if(!file)return
 preview.value=null;busy.value=true;notice.value='';final.value=false
 try{
  const {readBook}=await import('../shared/saba-xlsx.mjs')
  const book=await readBook(file)
  before=JSON.stringify(props.form)
  preview.value=prepareImport(book,props.form,props.catalog)
 }catch(err){notice.value='فایل پذیرفته نشد · '+err.message}
 finally{busy.value=false}
}
function apply(){
 const v=preview.value
 if(!v?.next||props.locked)return
 if(JSON.stringify(props.form)!==before){preview.value=null;notice.value='فرم تغییر کرده است. فایل را دوباره بررسی کنید.';return}
 for(const d of v.days)d.final=final.value
 emit('apply',v.next,v.days[0])
 notice.value=v.days.length+' روز کارگاه وارد شد · '+(final.value?'نهایی':'پیش‌نویس')+' · برای نگهداری، دفتر رمزدار را دانلود کنید.'
 preview.value=null
}
async function download(){
 if(!confirm('خروجی بدون رمز شامل هر دو کارگاه و فقط ستون‌های نمونه است. فایل را در محل خصوصی نگه دارید. ادامه می‌دهید؟'))return
 busy.value=true
 try{
  const {exportDays}=await import('../shared/saba-xlsx.mjs')
  const file=await exportDays(props.form,props.catalog)
  const a=document.createElement('a')
  a.download=file.name;a.href=URL.createObjectURL(file);a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }catch(e){notice.value='خروجی انجام نشد · '+e.message}
 finally{busy.value=false}
}
</script>
<template>
<section class="excel">
 <a href="/saba-daily.xlsx" download>دانلود اکسل نمونه</a>
 <label>ورود اطلاعات از اکسل<input type="file" accept=".xlsx" :disabled="locked||busy||!catalog.length" @change="read"></label>
 <button :disabled="busy||!catalog.length" @click="download">خروجی اکسل روزهای نهایی</button>
 <small>فقط فایل تکمیل‌شده با ستون‌های نمونه، تا ۲ مگابایت. پردازش روی دستگاه. هر شیفت یک ردیف توقف، حتی صفر. روز دارای سابقه جایگزین نمی‌شود.</small>
 <p role="status">{{notice}}</p>
 <div v-if="preview">
  <b>پیش‌نمایش · {{preview.preview.length}} ردیف معتبر</b>
  <div class="review">
   <p v-for="error in preview.errors" role="alert">{{error}}</p>
   <p v-for="r in preview.preview">{{r.title}} · {{r.index}} | {{r.values.map(x=>x||'—').join(' · ')}}</p>
  </div>
  <label><input type="checkbox" v-model="final"> روزهای واردشده نهایی و در گزارش محاسبه شوند</label>
  <button :disabled="locked||!preview.next" @click="apply">تأیید و ورود به دفتر</button>
  <button @click="preview=null">انصراف</button>
 </div>
</section>
</template>
<style scoped>
.excel{display:grid;gap:8px;background:#eef7f5;padding:12px;border-radius:12px;overflow-wrap:anywhere}
.excel>*{min-width:0}.excel input{display:block;max-width:100%;box-sizing:border-box}.excel a{color:#075953;font-weight:bold}.review{max-height:280px;overflow:auto}[role=alert]{color:#a32222}
</style>