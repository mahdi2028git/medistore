<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {monthDates,tehranToday} from '../shared/saba-survey.mjs'
import {csvOrSheetPaste} from '../shared/saba-commercial-manager-inputs.mjs'
import {previewSpecialImport} from '../shared/saba-urgent-target.mjs'
import {quantity} from '../shared/saba-order-plan.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
const props=defineProps({shop:String,month:String,day:String,chooseDay:Boolean,initialDay:String})
const category=ref('urgent'),preview=ref(null),paste=ref(''),importBusy=ref(false)
const categories={urgent:'فوری',custom:'اختصاصی',website:'سایت'}
const selected=ref(''),state=ref(null),draft=ref([]),search=ref(''),note=ref(''),busy=ref(false),failed=ref(false),dirty=ref(false)
const dates=computed(()=>monthDates(props.month+'/01')),date=computed(()=>props.chooseDay?selected.value:props.day)
const options=computed(()=>rankProducts(state.value?.catalog??[],search.value).slice(0,20))
const fa=v=>v==null?'نیازمند بررسی':new Intl.NumberFormat('fa-IR').format(v)
let seq=0
function resetDate(){selected.value=dates.value.includes(props.initialDay)?props.initialDay:dates.value.includes(tehranToday())?tehranToday():dates.value[0]??''}
async function load(){const n=++seq;state.value=null;draft.value=[];preview.value=null;dirty.value=false;failed.value=false;note.value='';if(!date.value)return
 try{const data=await $fetch('/api/planning/saba-urgent-targets',{query:{workshop:props.shop,date:date.value},retry:0,cache:'no-store'});if(n!==seq||data.date!==date.value||data.shop!==props.shop)return;state.value=data;draft.value=(data.targets??[]).map(r=>({...r,category:r.category??'urgent',priority:r.priority??'urgent',covered:r.covered??''}))}
 catch(e){if(n===seq)failed.value=!([401,403].includes(e.statusCode??e.response?.status))}}
onMounted(()=>{resetDate();load()})
watch(()=>[props.shop,props.month,props.day,props.initialDay],()=>{resetDate();load()})
function add(g){const intermediate=g.stage==='intermediate',kind=intermediate?'custom':category.value;if(!draft.value.some(r=>r.code===g.code&&r.category===kind))draft.value.push({code:g.code,name:g.name,unit:g.basis,quantity:'',category:kind,priority:kind==='urgent'?'urgent':'normal',covered:'',...(intermediate?{stage:'intermediate'}:{})});search.value='';dirty.value=true}
function previewRows(rows){preview.value=previewSpecialImport(rows,state.value?.catalog??[],props.shop,date.value)}
async function importFile(e){importBusy.value=true;preview.value=null;try{const file=e.target.files?.[0];if(!file||file.size>3000000)throw Error();if(/\.xlsx$/i.test(file.name)){const mod=await import('read-excel-file/browser');previewRows(await mod.default(file))}else if(/\.(csv|tsv|txt)$/i.test(file.name))previewRows(csvOrSheetPaste(await file.text()));else throw Error()}catch{preview.value={rows:[],errors:['فایل معتبر نیست؛ از xlsx یا کپی سلول‌ها استفاده کنید.']}}finally{importBusy.value=false}}
function applyPreview(){if(preview.value?.errors.length||!preview.value?.rows.length)return;for(const r of preview.value.rows){const i=draft.value.findIndex(x=>x.code===r.code&&x.category===r.category);if(i<0)draft.value.push(r);else draft.value[i]=r}dirty.value=true;preview.value=null}
async function save(){
 if(!state.value?.editable||busy.value)return
 const rows=draft.value.filter(r=>String(r.quantity).trim()!=='').map(r=>({...r,quantity:quantity(r.quantity)}))
 if(rows.some(r=>r.quantity===null||String(r.covered??'').trim()!==''&&(quantity(r.covered)===null||quantity(r.covered)>r.quantity))){note.value='تعداد را صحیح وارد کنید.';return}
 const day=date.value,shop=props.shop,n=seq;busy.value=true;note.value=''
 try{await $fetch('/api/planning/saba-urgent-targets',{method:'PUT',query:{workshop:shop,date:day},body:{rows,expectedRevision:state.value.revision},retry:0});if(n===seq){await load();notifyVisibleLiveChange('production-plan');note.value='هدف ویژه روز ذخیره شد؛ تخصیص ظرفیت نیازمند بررسی است.'}}
 catch(e){if(n===seq)note.value=(e.statusCode??e.response?.status)===409?'هدف تغییر کرده است؛ ورودی شما حفظ شده. نسخه جدید را بررسی کنید.':'ذخیره انجام نشد؛ دوباره تلاش کنید.'}
 finally{busy.value=false}
}
</script>
<template>
<section v-if="state||failed||chooseDay" class="urgent" dir="rtl">
<h3>هدف روزانه سفارش‌های ویژه · کارگاه {{fa(Number(shop))}}</h3>
<label v-if="chooseDay">روز کاری<select v-model="selected" :disabled="busy" @change="load"><option v-for="d in dates" :key="d" :value="d">{{d}}</option></select></label>
<p v-if="failed">اطلاعات دریافت نشد. <button @click="load">تلاش مجدد</button></p>
<template v-if="state">
<p>اولویت داخل هدف ماه است؛ تولید یا سفارش اضافه نیست. سفارش قطعی فوری اولویت دارد؛ مازاد پیشنهادی است و تحویل تضمین نشده.</p>
<p v-if="!state.current" class="warning">برنامه به‌روز و تأییدشده در دسترس نیست؛ ظرفیت، مواد و زمان آزاد نامعلوم است.</p>
<p v-if="!state.known">اطلاعات سفارش‌های قطعی در دسترس نیست.</p>
<p v-if="!state.rows.length">برای این روز هدف ویژه ثبت نشده است.</p>
<article v-for="r in state.rows" :key="r.code">
<strong>{{r.name}} · {{r.unit}}</strong>
<div>هدف ویژه مدیر: {{fa(r.manual)}} | سفارش فوری قطعی تا این روز (ناخالص): {{fa(state.known?r.acceptedDue:null)}}</div>
<div>تخصیص فوری تأییدشده روز: {{fa(r.assigned)}} | هدف اولویت: {{fa(r.priority)}}</div>
<div v-if="r.unallocated>0" class="warning">باقی هدف بدون تخصیص: {{fa(r.unallocated)}}؛ تا بررسی ظرفیت اجرا نشود.</div>
</article>
<details v-if="state.monthSpecial?.length"><summary>جمع ماهانه سفارش‌های ویژه</summary><p v-for="r in state.monthSpecial" :key="r.code">{{r.name}} · هدف پایه {{fa(r.baseline)}} · سفارش ویژه {{fa(r.gross)}} · پوشش تأییدشده {{fa(r.gross-r.net-r.unknown)}} · مازاد خالص {{fa(r.net)}} · پوشش نامشخص {{fa(r.unknown)}} · جمع پایه و مازاد {{fa(r.basePlusNet)}} {{r.unit}}</p></details>
<template v-if="state.editable">
<label>دسته سفارش<select v-model="category"><option v-for="(label,k) in categories" :key="k" :value="k">{{label}}</option></select></label>
<label>جستجوی کالای تولیدی<input v-model="search" placeholder="نام یا کد کالا" :disabled="busy"/></label>
<div v-if="search.trim()" class="results"><button v-for="g in options" :key="g.code" type="button" @click="add(g)">{{g.name}} · {{g.code}}<template v-if="g.stage==='intermediate'"> · مرحله میانی</template></button></div>
<article v-for="r in draft" :key="r.code+'|'+r.category" class="entry"><strong>{{r.name}} ({{r.unit}}) · {{r.stage==='intermediate'?'مرحله میانی':categories[r.category]}}</strong><label>تعداد هدف<input v-model="r.quantity" inputmode="numeric" :disabled="busy" @input="dirty=true"/></label><label v-if="r.stage!=='intermediate'">اولویت<select v-model="r.priority" @change="dirty=true"><option value="urgent">فوری</option><option value="normal">عادی</option></select></label><label v-if="r.stage!=='intermediate'">تعداد پوشش‌داده‌شده از موجودی، هدف یا سفارش قبلی (تأیید مدیر)<input v-model="r.covered" inputmode="numeric" placeholder="نامعلوم؛ صفر را صریح وارد کنید" :disabled="busy" @input="dirty=true"/></label><button type="button" class="secondary" :disabled="busy" @click="draft=draft.filter(x=>x!==r);dirty=true">حذف ردیف</button></article>
<details><summary>ورود هدف روز از Excel</summary><p>ستون‌ها: تاریخ شمسی، دسته (فوری/اختصاصی/سایت)، اولویت (فوری/عادی)، کد کالا، تعداد، پوشش تأییدشده (اختیاری). فقط روز انتخابی. فایل چند روزه را جداگانه بررسی کنید.</p><input type="file" accept=".xlsx,.csv,.tsv" :disabled="busy||importBusy" @change="importFile"/><textarea v-model="paste" placeholder="سلول‌های اکسل را اینجا کپی کنید"></textarea><button @click="previewRows(csvOrSheetPaste(paste))">پیش‌نمایش متن</button><template v-if="preview"><p v-for="e in preview.errors" :key="e" class="warning">{{e}}</p><p v-for="r in preview.rows" :key="r.code+'|'+r.category">{{r.name}} · {{categories[r.category]}} · {{fa(r.quantity)}} · پوشش {{fa(r.covered)}}</p><button :disabled="!!preview.errors.length||!preview.rows.length" @click="applyPreview">اعمال به پیش‌نویس</button></template></details>
<button type="button" :disabled="!dirty||busy" @click="save">ذخیره هدف ویژه روز</button>
</template>
<p v-else-if="state.canManage">روز گذشته، تعطیل یا تقویم تأییدنشده فقط خواندنی است.</p>
<p v-if="note" role="status">{{note}}</p>
</template>
</section>
</template>
<style scoped>
.urgent{margin:12px 0;padding:14px;border:1px solid #e8c98c;background:#fffdf6;border-radius:12px;color:#23483d;min-width:0}.urgent label,.entry{display:grid;gap:6px;margin:9px 0}.urgent input,.urgent select{max-width:100%;width:100%;box-sizing:border-box;padding:9px}.urgent button{padding:9px;border-radius:8px;max-width:100%;white-space:normal}.urgent article{padding:10px 0;border-bottom:1px solid #eadfc8}.warning{color:#8a4817}.results{display:grid;gap:4px;max-height:200px;overflow:auto}
</style>
