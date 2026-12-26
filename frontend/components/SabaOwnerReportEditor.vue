<script setup>
import {computed,ref,onMounted} from 'vue'
const props=defineProps({target:{type:Object,required:true}})
const emit=defineEmits(['close','saved'])
const endpoint='/api/planning/saba-report-owner',detail=ref(null),changes=ref(null),reason=ref(''),confirmed=ref(false),loading=ref(true),busy=ref(false),error=ref(''),dialog=ref(null)
const labels={edit:'ویرایش گزارش',void:'ابطال گزارش',delete:'حذف گزارش'}
const title=computed(()=>labels[props.target.action])
const mode=computed(()=>detail.value?.actions?.[props.target.action])
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d])
const canSubmit=computed(()=>!loading.value&&!busy.value&&!!detail.value&&!!mode.value&&detail.value.state==='active'&&confirmed.value&&reason.value.trim().length>=3)
async function load(){
 loading.value=true;error.value=''
 try{const r=props.target.report,x=await $fetch(endpoint,{query:{source:r.source,id:r.id,shop:r.shop??'',date:r.date??''},retry:0,cache:'no-store'});detail.value=x
 const record=x.report;changes.value={date:record.precision==='day'?record.date:null,rows:record.rows.map(v=>({name:v.name,quantity:v.quantity,materials:(v.materials??[]).map(m=>({net:m.net,waste:m.waste}))}))}
 }catch(e){error.value=e?.statusCode===403?'دسترسی مالک اصلی لازم است.':'گزارش دریافت نشد؛ دوباره تلاش کنید.'}finally{loading.value=false}
}
onMounted(()=>{dialog.value?.focus();void load()})
async function submit(){
 if(!canSubmit.value)return
 const r=props.target.report;busy.value=true;error.value=''
 try{const body={source:r.source,id:r.id,shop:r.shop??null,date:r.date??null,action:props.target.action,reason:reason.value,confirmed:true,revision:detail.value.revision,fingerprint:detail.value.fingerprint,changes:props.target.action==='edit'?{...changes.value,date:changes.value.date||null}:null}
 const result=await $fetch(endpoint,{method:'POST',body,retry:0,cache:'no-store'});if(!result.ok)throw Error()
 emit('saved',result)
 }catch(e){const code=e?.statusCode??e?.response?.status;error.value=code===403?'دسترسی مالک اصلی لازم است.':code===409?'گزارش یا منبع آن تغییر کرده؛ دوباره بارگیری کنید.':code===400?'مقادیر یا دلیل تغییر نامعتبر است.':'ثبت تغییر قطعی نشد؛ وضعیت را دوباره بررسی کنید.'}finally{busy.value=false}
}
</script>
<template>
 <div class="overlay" @click.self="!busy&&$emit('close')">
  <section ref="dialog" class="dialog" role="dialog" aria-modal="true" aria-labelledby="owner-edit-title" tabindex="-1" @keydown.esc="!busy&&$emit('close')">
   <h3 id="owner-edit-title">{{title}}</h3>
   <p>{{target.report.shop?'کارگاه '+fa(target.report.shop):'کارگاه نامشخص'}} · {{target.report.precision==='month'?fa(target.report.date?.slice(0,7)):fa(target.report.date)}}</p>
   <p v-if="loading" role="status">در حال دریافت…</p>
   <p v-if="error" role="alert" class="error">{{error}} <button v-if="!busy" type="button" @click="load">دریافت دوباره</button></p>
   <template v-if="detail">
    <p v-if="mode==='proposal'" class="notice">درخواست {{target.action==='edit'?'اصلاح':target.action==='void'?'ابطال':'حذف'}} ثبت می‌شود؛ مقدار تأییدشده و موجودی فعلاً تغییر نمی‌کند.</p>
    <p v-else-if="target.action!=='edit'">گزارش از فهرست فعال خارج می‌شود؛ اصل و سابقه آن محفوظ است.</p>
    <template v-if="target.action==='edit'&&changes">
     <label v-if="detail.report.source==='paper'">تاریخ دقیق (در صورت اطمینان)<input v-model="changes.date" dir="ltr" placeholder="۱۴۰۵/۱۰/۰۵"><small>اگر روز دقیق معلوم نیست، خالی بماند.</small></label>
     <article v-for="(row,i) in changes.rows" :key="i" class="edit-row">
      <label v-if="detail.report.source==='paper'">نام محصول<input v-model="row.name" maxlength="250"></label><strong v-else>{{row.name}}</strong>
      <label>مقدار محصول ({{detail.report.rows[i].unit}})<input v-model="row.quantity" inputmode="decimal"></label>
      <div v-for="(m,j) in row.materials" :key="j" class="material"><strong>{{detail.report.rows[i].materials[j].name}} · {{detail.report.rows[i].materials[j].unit}}</strong><label>مصرف<input v-model="m.net" inputmode="decimal"></label><label>ضایعات<input v-model="m.waste" inputmode="decimal"></label></div>
     </article>
    </template>
    <label>دلیل تغییر<textarea v-model="reason" maxlength="500" rows="2" :disabled="busy"/></label>
    <label class="verify"><input type="checkbox" v-model="confirmed" :disabled="busy"> تغییر را بررسی و تأیید کردم.</label>
   </template>
   <div class="actions"><button type="button" class="commit" :disabled="!canSubmit" @click="submit">{{busy?'در حال ثبت…':mode==='proposal'?'ثبت درخواست':title}}</button><button type="button" :disabled="busy" @click="$emit('close')">انصراف</button></div>
  </section>
 </div>
</template>
<style scoped>
.overlay{position:fixed;inset:0;z-index:1000;background:#133e36a0;display:grid;place-items:center;padding:12px}.dialog{width:min(100%,560px);max-height:90dvh;overflow:auto;background:white;color:#24342d;border-radius:16px;padding:18px;box-sizing:border-box;box-shadow:0 12px 40px #173a3740}.dialog h3{margin:0;color:#17665b;font-size:1.2rem}.dialog label{display:grid;gap:4px;margin:9px 0}.dialog input:not([type=checkbox]),textarea{box-sizing:border-box;width:100%;font:inherit;min-height:44px;border:1px solid #bdd2ca;border-radius:8px;padding:8px}.edit-row,.material{border-top:1px solid #e3ebe6;margin-top:8px;padding:8px 0}.material{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.material strong{grid-column:1/-1}.verify,.actions{display:flex!important;align-items:center;gap:8px;flex-wrap:wrap}.actions{position:sticky;bottom:0;background:white;padding:8px 0}.actions button,.dialog button{font:inherit;min-height:44px;padding:8px 14px;border:1px solid #b9d1c9;border-radius:8px;background:white;color:#173b35;cursor:pointer}.actions .commit{background:#17665b;color:white}.dialog button:disabled{opacity:.5}.notice{background:#fff2d6;padding:8px;border-radius:8px}.error{color:#9e2626}@media(max-width:480px){.overlay{padding:6px}.dialog{padding:12px}.actions button{flex:1}}
</style>
