<script setup>
import {computed,ref,watch} from 'vue'
import {documentIdentity,priorProforma,proformaPreview,proformaIdentityFromRows} from '../shared/saba-proforma-target.mjs'
import {csvOrSheetPaste} from '../shared/saba-commercial-manager-inputs.mjs'
const props=defineProps({month:String,shops:Array,catalog:Array,rows:Array,byShop:Object,disabled:Boolean})
const emit=defineEmits(['busy','saved'])
const number=ref(''),date=ref(''),preview=ref(null),file=ref(null),busy=ref(false),message=ref(''),checked=ref(false),show=ref(false),paste=ref('')
const fa=n=>new Intl.NumberFormat('fa-IR').format(n)
const doc=computed(()=>{try{return documentIdentity(number.value,date.value)}catch{return null}})
const duplicate=computed(()=>doc.value&&priorProforma(doc.value))
const current=r=>props.rows.find(x=>x.shop===r.shop&&x.code===r.code)?.quantity??0
const over=computed(()=>preview.value?.rows.some(r=>current(r)+r.quantity>1000000))
const scope=computed(()=>props.month+'|'+props.shops.join(','))
watch(scope,()=>{preview.value=null;checked.value=false;message.value=''})
watch([number,date],()=>{checked.value=false;message.value=''})
function begin(){busy.value=true;emit('busy',true);message.value='';preview.value=null;checked.value=false}
function finish(){busy.value=false;emit('busy',false)}
async function readFile(event){file.value=event.target.files?.[0]??null;await read()}
async function read(){
 if(!file.value||props.disabled||duplicate.value)return
 begin()
 try{const f=file.value;if(f.size>5000000)throw Error('حداکثر حجم فایل ۵ مگابایت است.')
 let rows,identity=null;if(/\.pdf$/i.test(f.name)&&import.meta.client){const {readProformaPdf}=await import('../shared/saba-proforma-pdf.mjs');const doc=await readProformaPdf(f);rows=doc.rows;identity=doc.identity}
 else if(/\.xlsx$/i.test(f.name)){const mod=await import('read-excel-file/browser');rows=await mod.default(f)}
 else if(/\.(csv|tsv|txt)$/i.test(f.name))rows=csvOrSheetPaste(await f.text())
 else throw Error('PDF متنی یا Excel جدید (xlsx) انتخاب کنید.')
 identity ||= proformaIdentityFromRows(rows)
 if(identity){if(!number.value)number.value=identity.number;if(!date.value)date.value=identity.date}
 preview.value=proformaPreview(rows,props.catalog,props.shops)
 }catch(e){message.value=e?.message||'فایل خوانده نشد؛ نسخه خوانا یا اکسل را امتحان کنید.'}finally{finish()}
}
function readPaste(){if(duplicate.value)return;preview.value=proformaPreview(csvOrSheetPaste(paste.value),props.catalog,props.shops);checked.value=false}
const applicable=computed(()=>doc.value&&!duplicate.value&&preview.value?.rows.length&&!preview.value.errors.length&&!over.value&&checked.value&&!busy.value&&!props.disabled)
async function apply(){
 if(!applicable.value)return
 if(!confirm('مقادیر پیش‌فاکتور به هدف ثابت ماه افزوده شود؟'))return
 const frozen={doc:{...doc.value},month:props.month,rows:[...preview.value.rows],shops:[...props.shops]};busy.value=true;emit('busy',true);message.value=''
 const outcomes=[];let changed=false
 try{for(const shop of frozen.shops){
  const rows=frozen.rows.filter(r=>r.shop===shop);if(!rows.length)continue
  try{const result=await $fetch('/api/planning/saba-proforma-target',{method:'POST',query:{month:frozen.month,workshop:shop},body:{...frozen.doc,expectedRevision:props.byShop[shop].revision,rows},retry:0})
   if(result.shop!==shop||result.month!==frozen.month||!['already','saved'].includes(result.status))throw Error()
   changed=changed||result.status==='saved';outcomes.push('کارگاه '+fa(Number(shop))+': '+(result.status==='saved'?'اضافه شد.':'قبلاً ثبت شده؛ دوباره اضافه نشد.'))
  }catch(e){const status=e?.statusCode??e?.response?.status;outcomes.push('کارگاه '+fa(Number(shop))+': '+(status===409?'نسخه یا سند تکراری؛ دوباره بررسی کنید.':'ذخیره نشد.'));if(status===401||status===403)break;}
 }}finally{preview.value=null;checked.value=false;finish();message.value=outcomes.join(' ');if(changed)emit('saved')}
}
</script>
<template>
 <details class="proforma" :open="show" @toggle="show=$event.target.open">
  <summary>افزودن پیش‌فاکتور به هدف ماه (PDF یا Excel)</summary>
  <p>مقادیر این سند به اهداف ثابت افزوده می‌شوند، نه جایگزین. ابتدا مشخصات و ردیف‌ها را بررسی کنید.</p>
  <div class="fields"><label>شماره پیش‌فاکتور<input v-model="number" inputmode="numeric" :disabled="busy||disabled" placeholder="شماره سند"></label><label>تاریخ شمسی سند<input v-model="date" dir="ltr" :disabled="busy||disabled" placeholder="۱۴۰۵/۱۰/۰۱"></label><label>ماه و کارگاه انتخاب‌شده<strong>{{month}} · {{shops.map(s=>'کارگاه '+fa(Number(s))).join('، ')}}</strong></label></div>
  <p v-if="duplicate" class="warning" role="status">پیش‌فاکتور ۶۱ مورخ ۱۴۰۵/۱۰/۰۱ قبلاً در اهداف هر دو کارگاه ثبت شده است و دوباره اضافه نمی‌شود.</p>
  <template v-else>
  <input type="file" accept=".pdf,.xlsx,.csv,.tsv" aria-label="فایل پیش‌فاکتور" :disabled="busy||disabled" @change="readFile">
  <button type="button" v-if="file&&!preview" :disabled="busy||disabled" @click="read">خواندن فایل</button>
  <details><summary>کپی جدول از Excel</summary><textarea v-model="paste" :disabled="busy||disabled" rows="4" placeholder="کد کالا، نام محصول، تعداد، واحد"/><button type="button" :disabled="!paste.trim()||busy||disabled" @click="readPaste">پیش‌نمایش جدول</button></details>
  <p v-if="!doc">اگر شماره و تاریخ سند خودکار خوانده نشد، آن‌ها را وارد کنید.</p>
  <p v-if="busy" role="status">در حال بررسی…</p>
  <template v-if="preview">
   <ul class="warning" v-if="preview.errors.length"><li v-for="e in preview.errors" :key="e">{{e}}</li></ul>
   <div class="preview" v-if="preview.rows.length"><table><thead><tr><th>کالا / کارگاه</th><th>هدف فعلی</th><th>افزوده</th><th>هدف جدید</th></tr></thead><tbody><tr v-for="r in preview.rows" :key="r.code"><td><strong>{{r.name}}</strong><small>{{r.code}} · کارگاه {{fa(Number(r.shop))}} · {{r.unit}}</small></td><td>{{fa(current(r))}}</td><td>{{fa(r.quantity)}}</td><td>{{fa(current(r)+r.quantity)}}</td></tr></tbody></table></div>
   <p v-if="over" class="warning">مجموع هدف یکی از کالاها بیش از یک میلیون است.</p>
   <label class="confirm"><input type="checkbox" v-model="checked" :disabled="!!preview.errors.length||over||busy||disabled">تعداد و همه ردیف‌های فایل را با پیش‌نمایش مقایسه و تأیید کردم.</label>
   <button type="button" :disabled="!applicable" @click="apply">افزودن قطعی به هدف ماه</button>
   <button type="button" @click="preview=null;checked=false" :disabled="busy">انصراف</button>
  </template>
  </template>
  <p v-if="message" role="status">{{message}}</p>
  <p v-if="disabled&&!busy">ابتدا تغییرات قبلی هدف را ذخیره یا کنار بگذارید.</p>
 </details>
</template>
<style scoped>
.proforma{background:white;border:1px solid #d5e7df;border-radius:12px;padding:14px;margin:12px 0;line-height:1.75}.proforma>summary{font-weight:800;cursor:pointer;color:#16473f}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}.fields label{display:flex;flex-direction:column;gap:4px}.fields input,.proforma textarea{box-sizing:border-box;width:100%;border:1px solid #bfd8cd;border-radius:8px;padding:10px;font:inherit}.proforma button{font:inherit;border:0;background:#17665c;color:white;border-radius:8px;padding:9px 14px;margin:7px 4px;cursor:pointer}.proforma button:disabled{opacity:.5;cursor:default}.preview{max-height:430px;overflow:auto;border:1px solid #d5e7df;border-radius:8px;margin:10px 0}.preview table{width:100%;border-collapse:collapse;min-width:420px}.preview th,.preview td{padding:9px;text-align:right;border-bottom:1px solid #edf4ef}.preview th{position:sticky;top:0;background:#e8f4ed}.preview small{display:block;color:#56746b}.warning{color:#9e4437}.confirm{display:flex;align-items:flex-start;gap:8px}.confirm input{width:auto;margin-top:8px}
</style>
