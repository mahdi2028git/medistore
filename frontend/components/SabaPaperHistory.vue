<script setup>
import {computed,ref,onMounted} from 'vue'
import {paperStatusLabel} from '../shared/saba-paper-registration.mjs'
const props=defineProps({manager:Boolean,allowed:Array,initialWorkshop:String})
const month=ref(''),shop=ref(props.allowed?.includes(props.initialWorkshop)?props.initialWorkshop:''),data=ref({reports:[]}),busy=ref(false),error=ref('')
const fa=v=>String(v??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d])
const stages={cut:'برش',work:'دوخت / نیمه‌ساخته',pack:'بسته‌بندی'}
const labels={day:'تاریخ ثبت‌شده',month:'فقط ماه مشخص است',unknown:'تاریخ نامشخص'}
const months=ref([])
async function load(){
 busy.value=true;error.value=''
 try{const x=await $fetch('/api/planning/saba-paper-history',{query:{...(month.value?{month:month.value}:{}),...(shop.value?{workshop:shop.value}:{})},retry:0,cache:'no-store'})
 data.value=x
 if(!month.value)months.value=[...new Set(x.reports.map(r=>r.month).filter(Boolean))].sort().reverse()
 }catch{data.value={reports:[]};error.value='گزارش‌های کاغذی باز نشدند. دوباره تلاش کنید.'}finally{busy.value=false}
}
const groups=computed(()=>{const map=new Map();for(const r of data.value.reports){const key=r.precision+'|'+(r.date??'')+'|'+(r.shop??'');if(!map.has(key))map.set(key,{key,date:r.date,precision:r.precision,shop:r.shop,reports:[]});map.get(key).reports.push(r)}return [...map.values()]})
onMounted(load)
useVisibleLiveRefresh(async()=>{await load();return !error.value},{enabled:()=>!busy.value,interval:120000,scopes:['production-reports','production-plan']})
</script>
<template>
 <section class="paper-history" aria-label="گزارش‌های کاغذی تولید">
 <h2>گزارش‌های کاغذی تولید <small>({{fa(data.reports.length)}} صفحه)</small></h2>
 <p class="note">تاریخ تولید فرم و وضعیت ثبت در سپیدار جداگانه نمایش داده می‌شوند.</p>
 <div class="filters"><label>ماه<select v-model="month" :disabled="busy" @change="load"><option value="">همه ماه‌ها</option><option v-for="m in months" :key="m" :value="m">{{fa(m)}}</option></select></label><label v-if="allowed.length>1">کارگاه<select v-model="shop" :disabled="busy" @change="load"><option value="">همه کارگاه‌ها</option><option v-for="w in allowed" :key="w" :value="w">کارگاه {{fa(w)}}</option></select></label></div>
 <p v-if="error" role="alert">{{error}}</p><p v-else-if="busy" role="status">در حال دریافت…</p><p v-else-if="!data.reports.length">گزارشی در این بازه ثبت نشده است.</p>
 <p v-if="data.truncated||data.invalid" class="note">بخشی از مستندات نیازمند بررسی است.</p>
 <details v-for="g in groups" :key="g.key" class="group"><summary><strong>{{g.shop?'کارگاه '+fa(g.shop):'کارگاه نامشخص'}} · {{g.precision==='month'?fa(g.date?.slice(0,7)):fa(g.date)}}</strong><span> {{labels[g.precision]}} · {{fa(g.reports.length)}} گزارش</span></summary>
 <article v-for="r in g.reports" :key="r.id" class="entry"><div class="heading"><b>{{stages[r.stage]??'مرحله نامشخص'}} · {{fa(r.rows.length)}} قلم</b><span :class="['status','sepidar-'+r.sepidarStatus]">{{paperStatusLabel[r.sepidarStatus]??'نیازمند بررسی'}}</span></div>
 <p>صفحه {{fa(r.page)}}<span v-if="r.uncertain"> · نیازمند بررسی</span></p>
 <details><summary>کالاها و مصرف مواد</summary><div v-for="(x,i) in r.rows" :key="i" class="row"><strong>{{x.name??'نام نامشخص'}} · {{fa(x.quantity)}} {{x.unit??''}}</strong><small v-if="x.code">کد {{x.code}}</small><ul><li v-for="(m,j) in x.materials" :key="j">{{m.name??'ماده نامشخص'}}: مصرف {{fa(m.net)}} {{m.unit??''}} · ضایعات {{fa(m.waste)}}</li></ul></div></details>
 <NuxtLink v-if="manager&&r.sourceSha256" :to="{path:'/production/paper-reports',query:{source:r.sourceSha256,page:String(r.page)}}">مشاهده و بررسی اصل گزارش</NuxtLink>
 </article></details>
 </section>
</template>
<style scoped>
.paper-history{padding:clamp(12px,4vw,24px);background:#fff;border:1px solid #dfe7e4;border-radius:18px}.paper-history h2{margin:0 0 8px;font-size:1.2rem}.note{font-size:.87rem;color:#76521d}.filters,.heading{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.filters label{display:grid;gap:4px}select,button{font:inherit;min-height:44px;background:white;border:1px solid #b9d1c9;border-radius:8px;padding:8px}.group,.entry{border:1px solid #dce7e1;border-radius:12px;padding:10px;margin:10px 0}.group>summary{display:grid;gap:4px}.group>summary span,.entry p{font-size:.88rem;color:#456355}.status{background:#fff1ce;border-radius:8px;padding:4px 8px;color:#784a00}.status.checked,.status.sepidar-registered{background:#d9f3e5;color:#165c43}.status.sepidar-missing{background:#ffe5e5;color:#9e2626}.row{padding:8px;border-top:1px solid #e3ece7}.row small{display:block;color:#56746a}.row ul{margin:8px 0;padding-right:20px}summary{cursor:pointer;color:#06635f;padding:8px 0}a{display:inline-block;padding:8px 0;color:#06635f}
</style>
