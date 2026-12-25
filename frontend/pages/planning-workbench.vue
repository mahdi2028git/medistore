<script setup>
import SabaManagerNav from '../components/SabaManagerNav.vue'
import {clearOperatorDrafts} from '../shared/saba-operator-draft.mjs'
definePageMeta({path:"/dashboard/planning"})
useHead({title:'میز کار تیمی صبا'})
const route=useRoute()
const lanes=[['todo','برای انجام'],['doing','در حال انجام'],['review','در انتظار تأیید'],['done','انجام‌شده']]
const priorities={normal:'عادی',high:'مهم',urgent:'فوری'}
const units=['فروش صبا','برش کارگاه ۱','دوخت کارگاه ۱','بسته‌بندی کارگاه ۱','برش کارگاه ۲','دوخت کارگاه ۲','بسته‌بندی کارگاه ۲','انبار صبا','حسابداری صبا','کنترل کیفیت صبا','مدیریت صبا']
const blank=(status='todo')=>({title:'',description:'',assignee:'',unit:'',due:'',priority:'normal',status,labels:[],checklist:[],links:[]})
const loaded=ref(null),board=ref(''),archive=ref(false),screen=ref('cards'),busy=ref(false),error=ref(''),message=ref('')
const search=ref(''),onlyMine=ref(false),priority=ref(''),filterUnit=ref('')
const register=ref(false),auth=ref({name:'',email:'',password:''}),newBoard=ref('')
const edit=ref(null),comment=ref(''),checkItem=ref(''),dragging=ref(null),over=ref('')
const status=computed(()=>loaded.value?.status)
const dashboardManager=ref(false)
const active=computed(()=>['active','admin'].includes(status.value))
const admin=computed(()=>status.value==='admin')
const persian=s=>String(s||'').trim().toLowerCase().replaceAll('ي','ی').replaceAll('ك','ک')
const num=n=>(n||0).toLocaleString('fa-IR')
const date=v=>v?new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v)):''
const member=id=>loaded.value?.members?.find(m=>m.id===id)?.name||(id?'عضو غیرفعال':'بدون مسئول')
const visible=computed(()=>(loaded.value?.cards||[]).filter(c=>
 (!onlyMine.value||c.assignee===loaded.value?.user?.id)&&(!priority.value||c.priority===priority.value)&&(!filterUnit.value||c.unit===filterUnit.value)&&
 persian([c.title,c.description,c.unit,member(c.assignee),...c.labels].join(' ')).includes(persian(search.value))))

const affiliations={workshop1:'کارگاه ۱',workshop2:'کارگاه ۲',office:'دفتر / سایر'}
const accessRoles={ordinary:'کاربر معمولی',tailor:'خیاط',workshop_lead:'مسئول کارگاه',warehouse:'انباردار',warehouse_manager:'مدیر انبار',technical:'مسئول فنی',accounting:'حسابدار',planning_manager:'مدیر برنامه‌ریزی'}
const dailyStates={todo:'برای انجام',doing:'در حال انجام',done:'انجام‌شده'}
const selectedAff=ref(''), daily=ref(null), dailyFilter=ref({affiliation:'',day:''}), dailyPending=ref(null)
const dailyBlank=()=>({day:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),title:'',status:'done',quantity:'',unit:'',note:''})
const reportForm=ref(dailyBlank())
async function loadDaily(){daily.value=await $fetch('/api/planning/team',{query:{daily:'1',...dailyFilter.value}});selectedAff.value=daily.value.affiliation}
async function setAffiliation(){await run(async()=>{await $fetch('/api/planning/team',{method:'POST',body:{action:'affiliation',affiliation:selectedAff.value}});await loadDaily();message.value='محل فعالیت ذخیره شد.'})}
async function saveDaily(){await run(async()=>{
 const f=reportForm.value,raw=String(f.quantity).trim().replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(d)%10)).replace(/[٬,]/g,'').replace(/٫/g,'.')
 if(raw&&!/^\d+(?:\.\d+)?$/.test(raw)){error.value='مقدار واردشده معتبر نیست.';return}
 const row={...f,quantity:raw?Number(raw):null},key=JSON.stringify(row)
 if(dailyPending.value?.key!==key)dailyPending.value={key,id:crypto.randomUUID()}
 await $fetch('/api/planning/team',{method:'POST',body:{action:'daily-create',id:dailyPending.value.id,...row}})
 reportForm.value={...dailyBlank(),day:f.day};dailyPending.value=null;await loadDaily();message.value='گزارش روزانه ثبت شد.'
})}

function clear(){error.value='';message.value=''}
function report(e){error.value=e.data?.message||e.data?.statusMessage||'ارتباط برقرار نشد. دوباره تلاش کنید.'}
async function load(){
 try{const x=await $fetch('/api/planning/team',{query:{board:board.value,archive:archive.value?'1':'0'}})
 loaded.value=x;if(x.board)board.value=x.board
 dashboardManager.value=false;if(['active','admin'].includes(x.status))try{dashboardManager.value=(await $fetch('/api/planning/saba-dashboard-summary',{query:{access:'1'},cache:'no-store',retry:0})).manager===true}catch{}
 }catch(e){if(e.statusCode===401||e.response?.status===401)loaded.value={status:'guest'};else {loaded.value=null;report(e)}}
}
async function run(fn){if(busy.value)return;busy.value=true;clear();try{return await fn()}catch(e){report(e)}finally{busy.value=false}}
onMounted(()=>run(async()=>{await load();if(admin.value&&route.query.view==='members')screen.value='members'}))
async function authenticate(){await run(async()=>{
 await $fetch(register.value?'/api/register':'/api/login',{method:'POST',body:auth.value})
 auth.value.password=''
 await load()
 if(register.value&&status.value==='unregistered'){await $fetch('/api/planning/team',{method:'POST',body:{action:'join',affiliation:selectedAff.value}});await load()}
 })}
async function signOut(){await run(async()=>{
 await $fetch(admin.value?'/dashboard/imed-manager/api/logout':'/api/logout',{method:'POST'});clearOperatorDrafts()
 edit.value=null;screen.value='cards';daily.value=null;dailyPending.value=null;selectedAff.value='';reportForm.value=dailyBlank();await load()
 })}
async function selectBoard(id){await run(async()=>{board.value=id;screen.value='cards';edit.value=null;await load()})}
async function show(which){await run(async()=>{screen.value=which;archive.value=which==='archive';edit.value=null;if(which==='daily')await loadDaily();else await load()})}
async function post(action,data={},text='ذخیره شد.'){
 return run(async()=>{
  const r=await $fetch('/api/planning/team',{method:'POST',body:{action,boardId:board.value,...data}})
  if(action==='board'){newBoard.value='';board.value=r.id;screen.value='cards';archive.value=false}
  await load();if(!error.value)message.value=text;return r
 })
}
function open(c){edit.value=c?JSON.parse(JSON.stringify(c)):blank();comment.value='';checkItem.value=''}
function create(lane){open();edit.value.status=lane}
function normalizeCard(c){return {...c,labels:typeof c.labels==='string'?c.labels.split(/[،,]/).map(s=>s.trim()).filter(Boolean):c.labels,links:typeof c.links==='string'?c.links.split('\n').map(s=>s.trim()).filter(Boolean):c.links}}
async function save(){
 const c=edit.value,ok=await post(c.id?'edit':'create',{id:c.id,revision:c.revision,card:normalizeCard(c)})
 if(ok)edit.value=null
}
function addCheck(){const t=checkItem.value.trim();if(t&&edit.value.checklist.length<40){edit.value.checklist.push({text:t,done:false});checkItem.value=''}}
async function note(){
 const c=edit.value
 if(!comment.value.trim())return
 const saved=await post('comment',{id:c.id,revision:c.revision,text:comment.value},'یادداشت ثبت شد.')
 if(saved){edit.value.comments=saved.comments;edit.value.revision=saved.revision;comment.value=''}
}
async function move(c,to){if(c.status!==to)await post('move',{id:c.id,revision:c.revision,status:to},'کارت جابه‌جا شد.')}
async function drop(to){
 const c=dragging.value;over.value='';dragging.value=null
 if(c)await move(c,to)
}
async function setArchive(c,restore){
 if(await post(restore?'restore':'archive',{id:c.id,revision:c.revision},restore?'کارت برگردانده شد.':'کارت بایگانی شد.'))edit.value=null
}
function exportCsv(){
 const cell=v=>{const s=String(v??'');return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
 const lines=[['عنوان','شرح','مسئول','واحد','مهلت','اولویت','ستون'],...visible.value.map(c=>[c.title,c.description,member(c.assignee),c.unit,c.due,priorities[c.priority],lanes.find(x=>x[0]===c.status)?.[1]])].map(r=>r.map(cell).join(','))
 const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='planning-team.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
</script>

<template>
<main class="work" dir="rtl">
 <header class="top">
  <div><p class="brand">توسعه تجهیز صبا · Planning</p><h1>میز کار تیمی</h1><p>ثبت، تقسیم و پیگیری کارها در یک تابلو</p></div>
  <div class="top-actions" v-if="status&&status!=='guest'">
   <span>{{loaded.user?.name}}</span><button :disabled="busy" @click="signOut">خروج</button>
   <a v-if="admin" href="/dashboard">داشبورد مدیریت</a>
  </div>
 </header>
 <SabaManagerNav v-if="active&&dashboardManager" :scope="{manager:true,admin}"/>
 <p v-if="error&&!edit" role="alert" class="alert">{{error}}</p>
 <p v-if="message&&!edit" role="status" class="feedback">{{message}}</p>
 <p v-if="!loaded&&busy" role="status">در حال بارگیری…</p>
 <button v-if="!loaded&&!busy" @click="run(load)">تلاش دوباره</button>

 <section v-if="status==='guest'" class="welcome">
  <h2>{{register?'ساخت حساب برای میز کار':'ورود به میز کار'}}</h2>
  <p>بعد از ثبت‌نام، با تأیید مدیر به تابلوهای تیم دسترسی پیدا می‌کنید.</p>
  <form @submit.prevent="authenticate" class="form">
   <label v-if="register">نام و نام خانوادگی<input v-model="auth.name" maxlength="100" required autocomplete="name"></label>
   <label>ایمیل<input v-model="auth.email" type="email" dir="ltr" maxlength="254" required autocomplete="username"></label>
   <label>رمز عبور<input v-model="auth.password" type="password" dir="ltr" :minlength="register?8:undefined" maxlength="128" required :autocomplete="register?'new-password':'current-password'"></label>
   <div v-if="register"><label>محل فعالیت<select v-model="selectedAff" required><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :value="k" :key="k">{{label}}</option></select></label></div>
   <button class="primary" :disabled="busy">{{register?'ثبت‌نام و درخواست عضویت':'ورود'}}</button>
  </form>
  <div class="line"><button :disabled="busy" @click="register=!register;clear()">{{register?'حساب دارم':'ساخت حساب'}}</button><a href="/dashboard">ورود مدیر</a></div>
 </section>
 <section v-else-if="loaded&&!active" class="welcome">
  <template v-if="status==='unregistered'"><h2>عضویت در میز کار صبا</h2><p>برای مشاهدهٔ تابلوها درخواست عضویت بدهید.</p><form class="form" @submit.prevent="post('join',{affiliation:selectedAff},'درخواست عضویت ثبت شد.')"><label>محل فعالیت<select v-model="selectedAff" required><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :value="k" :key="k">{{label}}</option></select></label><button class="primary" :disabled="busy">درخواست عضویت</button></form></template>
  <template v-else-if="status==='pending'"><h2>در انتظار تأیید مدیر</h2><p>درخواست عضویت شما ثبت شده. بعد از تأیید، این صفحه را تازه کنید.</p><button :disabled="busy" @click="run(load)">بررسی وضعیت</button></template>
  <template v-else><h2>دسترسی غیرفعال است</h2><p>برای فعال کردن دسترسی با مدیر صبا هماهنگ کنید.</p></template>
 </section>

 <template v-if="active">
  <nav class="tabs" aria-label="بخش‌های میز کار">
   <button :class="{tabOn:screen==='cards'}" :disabled="busy" @click="show('cards')">تابلوی کارها</button>
   <button :class="{tabOn:screen==='archive'}" :disabled="busy" @click="show('archive')">بایگانی</button>
   <button :class="{tabOn:screen==='daily'}" :disabled="busy" @click="show('daily')">کارهای روزانه</button>
   <NuxtLink v-if="!dashboardManager&&(admin||daily?.role==='planning_manager')" to="/dashboard/saba-product-targets">هدف تولید کالاها</NuxtLink><NuxtLink v-if="admin||daily?.role==='planning_manager'" to="/dashboard/saba-hourly-capacity">ظرفیت واقعی و اسمی ساعتی</NuxtLink><NuxtLink v-if="!dashboardManager&&daily?.role==='planning_manager'" to="/dashboard/saba-production-review">گزارش واقعی تولید و برنامهٔ ماهانه</NuxtLink>
   <NuxtLink v-if="!dashboardManager&&daily?.role==='planning_manager'" to="/dashboard/saba-flow-review">گردش پیشنهادی انبار و برنامه ده‌روزه</NuxtLink>
   <NuxtLink v-if="!dashboardManager&&(['workshop1','workshop2'].includes(daily?.affiliation)||daily?.role==='planning_manager')" to="/dashboard/saba-daily-report">ثبت گزارش روزانه</NuxtLink>
   <button v-if="admin" :class="{tabOn:screen==='members'}" :disabled="busy" @click="show('members')">اعضا و درخواست‌ها</button>
   <a v-if="admin" href="/dashboard/planning-legacy">کارهای قبلی مدیر</a>
  </nav>

  <section class="panel" v-if="screen==='members'&&admin">
   <h2>مدیریت کاربران صبا</h2><p>ثبت‌نام با نقش معمولی است. تأیید عضویت و تعیین مسئولیت جداست و هیچ نقشی دسترسی مدیر کل نمی‌دهد.</p>
   <p v-if="!loaded.requests?.length">هنوز درخواست عضویتی ثبت نشده است.</p>
   <ul class="people">
    <li v-for="p in loaded.requests" :key="p.id">
     <div><strong>{{p.name}}</strong><br><bdi>{{p.email}}</bdi><p>{{affiliations[p.affiliation]||"محل فعالیت مشخص نشده"}}</p></div>
     <form class="line" @submit.prevent="post('daily-role',{userId:Number(p.id),role:p.role,affiliation:p.affiliation},'دسترسی صبا ذخیره شد.')"><label>مسئولیت<select v-model="p.role" required><option v-for="(label,k) in accessRoles" :key="k" :value="k">{{label}}</option></select></label><label>محل فعالیت<select v-model="p.affiliation" required><option :value="null">انتخاب کنید</option><option v-for="(label,k) in affiliations" :value="k" :key="k" :disabled="p.role==='workshop_lead'&&k==='office'">{{label}}</option></select></label><button :disabled="busy">ذخیرهٔ دسترسی</button></form>
     <span>{{{active:'فعال',pending:'در انتظار',revoked:'غیرفعال'}[p.state]}}</span>
     <button v-if="p.state!=='active'" :disabled="busy" @click="post('member',{userId:Number(p.id),state:'active'},'عضویت فعال شد.')">تأیید عضویت</button>
     <button v-if="p.state!=='revoked'" :disabled="busy" @click="post('member',{userId:Number(p.id),state:'revoked'},'دسترسی غیرفعال شد.')">غیرفعال کردن</button>
    </li>
   </ul>
   <form class="line" @submit.prevent="post('board',{title:newBoard},'تابلو ساخته شد.')"><label>نام تابلوی جدید<input v-model="newBoard" required maxlength="100"></label><button class="primary" :disabled="busy">ساخت تابلو</button></form>
  </section>

  <section class="panel" v-else-if="screen==='daily'">
   <h2>{{daily?.team?'گزارش روزانهٔ تیم صبا':'کارهای روزانهٔ من'}}</h2>
   <p>این گزارش‌ها از آمار رسمی تولید جدا هستند. نمایش گزارش همکاران به دسترسی صبا محدود است.</p>
   <form v-if="!admin&&daily?.role==='ordinary'" class="line" @submit.prevent="setAffiliation"><label>محل فعالیت<select v-model="selectedAff" required><option value="">انتخاب کنید</option><option v-for="(label,k) in affiliations" :value="k" :key="k">{{label}}</option></select></label><button :disabled="busy">ذخیرهٔ محل فعالیت</button></form>
   <form v-if="!admin&&daily?.affiliation" class="form" @submit.prevent="saveDaily">
    <label>روز کاری<input v-model="reportForm.day" type="date" required></label>
    <label>کار انجام‌شده یا برنامهٔ روز<input v-model.trim="reportForm.title" maxlength="160" required></label>
    <label>وضعیت<select v-model="reportForm.status"><option v-for="(label,k) in dailyStates" :key="k" :value="k">{{label}}</option></select></label>
    <div class="line"><label>مقدار (اختیاری)<input v-model="reportForm.quantity" inputmode="decimal" maxlength="20"></label><label>واحد (اختیاری)<input v-model.trim="reportForm.unit" maxlength="40"></label></div>
    <label>یادداشت (اختیاری)<textarea v-model.trim="reportForm.note" maxlength="1000" rows="3"></textarea></label>
    <button class="primary" :disabled="busy">ثبت کار روزانه</button>
   </form>
   <form class="line filters" @submit.prevent="run(loadDaily)">
    <label>تاریخ<input v-model="dailyFilter.day" type="date"></label>
    <label v-if="daily?.canFilter">محل فعالیت<select v-model="dailyFilter.affiliation"><option value="">همه</option><option v-for="(label,k) in affiliations" :key="k" :value="k">{{label}}</option></select></label>
    <button :disabled="busy">نمایش گزارش‌ها</button>
   </form>
   <p v-if="daily&&!daily.entries?.length">گزارشی برای نمایش نیست.</p>
   <p v-if="daily?.truncated">۱۰۰ گزارش اخیر نمایش داده می‌شود؛ برای دیدن روزی دیگر تاریخ را انتخاب کنید.</p>
   <ul class="people"><li v-for="r in daily?.entries||[]" :key="r.id">
    <div><strong>{{r.title}}</strong><p>{{date(r.day)}} · {{dailyStates[r.status]}} · {{affiliations[r.affiliation]}}<template v-if="daily?.team&&r.name"> · {{r.name}}</template></p>
    <p v-if="r.quantity!=null">{{num(r.quantity)}} {{r.unit}}</p><p v-if="r.note">{{r.note}}</p></div>
   </li></ul>
  </section>

  <template v-else>
   <section class="panel">
    <div class="line"><label>تابلو<select :value="board" :disabled="busy" @change="selectBoard($event.target.value)"><option v-for="b in loaded.boards" :key="b.id" :value="b.id">{{b.title}}</option></select></label>
     <button v-if="!archive" class="primary" :disabled="busy" @click="create('todo')">＋ کار جدید</button>
     <button :disabled="busy" @click="run(load)">تازه‌سازی</button><button :disabled="!visible.length" @click="exportCsv">خروجی CSV</button>
    </div>
    <div class="line filters">
     <label>جست‌وجو<input v-model="search" placeholder="عنوان، مسئول یا برچسب"></label>
     <label>اولویت<select v-model="priority"><option value="">همه</option><option v-for="(label,key) in priorities" :key="key" :value="key">{{label}}</option></select></label>
     <label>واحد<select v-model="filterUnit"><option value="">همه</option><option v-for="u in units" :key="u">{{u}}</option></select></label>
     <label class="check"><input v-model="onlyMine" type="checkbox">فقط کارهای من</label><span>{{num(visible.length)}} کار</span>
    </div>
   </section>
   <p v-if="loaded.truncated" class="alert">فقط ۵۰۰ کارت اخیر نمایش داده می‌شود.</p>
   <section v-if="archive" class="panel">
    <h2>بایگانی</h2><p v-if="!visible.length">کارت بایگانی‌شده‌ای برای نمایش نیست.</p>
    <ul class="people"><li v-for="c in visible" :key="c.id"><strong>{{c.title}}</strong><button :disabled="busy" @click="setArchive(c,true)">بازگرداندن به تابلو</button></li></ul>
   </section>
   <div v-else class="board">
    <section v-for="[key,title] in lanes" :key="key" class="lane" :class="{target:over===key}" @dragover.prevent="over=key" @drop.prevent="drop(key)">
     <h2>{{title}} <small>{{num(visible.filter(c=>c.status===key).length)}}</small></h2>
     <article v-for="c in visible.filter(x=>x.status===key)" :key="c.id" class="card" :draggable="!busy" @dragstart="dragging=c;$event.dataTransfer.setData('text/plain',c.id)" @dragend="dragging=null;over=''">
      <div class="tags"><span :class="c.priority">{{priorities[c.priority]}}</span><span v-for="l in c.labels" :key="l">{{l}}</span></div>
      <button class="cardTitle" @click="open(c)">{{c.title}}</button>
      <p>{{member(c.assignee)}}<template v-if="c.unit"> · {{c.unit}}</template></p>
      <p v-if="c.due">مهلت: {{date(c.due)}}</p>
      <p v-if="c.checklist.length||c.comments.length">{{c.checklist.length?num(c.checklist.filter(x=>x.done).length)+' از '+num(c.checklist.length)+' مرحله ':''}}{{c.comments.length?' · '+num(c.comments.length)+' یادداشت':''}}</p>
      <label class="small">انتقال به<select aria-label="انتقال کارت" :value="c.status" :disabled="busy" @change="move(c,$event.target.value);$event.target.value=c.status"><option v-for="[k,t] in lanes" :key="k" :value="k">{{t}}</option></select></label>
     </article>
     <button class="add" :disabled="busy" @click="create(key)">＋ افزودن کار</button>
    </section>
   </div>
  </template>
 </template>

 <div v-if="edit&&active" class="overlay" @click.self="!busy&&(edit=null)" @keydown.esc="!busy&&(edit=null)">
  <section class="modal" role="dialog" aria-modal="true" aria-labelledby="card-heading">
   <div class="line between"><h2 id="card-heading">{{edit.id?'جزئیات کارت':'کار جدید'}}</h2><button :disabled="busy" @click="edit=null">بستن ×</button></div>
   <p v-if="error" role="alert" class="alert">{{error}}</p><p v-if="message" role="status" class="feedback">{{message}}</p>
   <p v-if="edit.creator" class="muted">ثبت توسط {{edit.creator.name}} · {{date(edit.createdAt)}}</p>
   <form class="form" @submit.prevent="save">
    <label>عنوان<input v-model="edit.title" required maxlength="160"></label>
    <label>توضیحات<textarea v-model="edit.description" rows="3" maxlength="4000"></textarea></label>
    <div class="grid">
     <label>مسئول<select v-model="edit.assignee"><option value="">بدون مسئول</option><option v-if="edit.assignee&&!loaded.members.some(m=>m.id===edit.assignee)" :value="edit.assignee">عضو غیرفعال</option><option v-for="m in loaded.members" :key="m.id" :value="m.id">{{m.name}}</option></select></label>
     <label>واحد<select v-model="edit.unit"><option value="">انتخاب نشده</option><option v-for="u in units" :key="u">{{u}}</option></select></label>
     <label>مهلت<input v-model="edit.due" type="date"></label>
     <label>اولویت<select v-model="edit.priority"><option v-for="(label,key) in priorities" :key="key" :value="key">{{label}}</option></select></label>
     <label>ستون<select v-model="edit.status"><option v-for="[k,t] in lanes" :key="k" :value="k">{{t}}</option></select></label>
     <label>برچسب‌ها<input :value="Array.isArray(edit.labels)?edit.labels.join('، '):edit.labels" placeholder="با ویرگول جدا کنید" maxlength="300" @input="edit.labels=$event.target.value"></label>
    </div>
    <label>پیوندهای مرتبط (هر پیوند HTTPS یک خط)<textarea :value="Array.isArray(edit.links)?edit.links.join('\n'):edit.links" rows="2" maxlength="7000" @input="edit.links=$event.target.value"></textarea></label>
    <a v-for="link in (Array.isArray(edit.links)?edit.links:[])" :key="link" :href="link" target="_blank" rel="noopener noreferrer" class="external">{{link}}</a>
    <div class="list"><h3>چک‌لیست</h3>
     <div v-for="(x,i) in edit.checklist" :key="i" class="line"><label class="check"><input v-model="x.done" type="checkbox">{{x.text}}</label><button type="button" :aria-label="'حذف '+x.text" @click="edit.checklist.splice(i,1)">×</button></div>
     <div class="line"><input v-model="checkItem" maxlength="140" aria-label="مرحلهٔ جدید" placeholder="مرحلهٔ جدید" @keydown.enter.prevent="addCheck"><button type="button" @click="addCheck">افزودن مرحله</button></div>
    </div>
    <div class="line"><button class="primary" :disabled="busy">ذخیره کارت</button><button v-if="edit.id" type="button" :disabled="busy" @click="setArchive(edit,false)">بایگانی</button></div>
   </form>
   <div v-if="edit.id" class="list">
    <h3>یادداشت‌های تیم</h3>
    <article v-for="(n,i) in edit.comments" :key="i" class="note"><strong>{{n.author.name}}</strong> <small>{{date(n.at)}}</small><p>{{n.text}}</p></article>
    <form class="form" @submit.prevent="note"><label>یادداشت جدید<textarea v-model="comment" rows="2" maxlength="1500" required></textarea></label><div><button :disabled="busy">ارسال یادداشت</button></div></form>
   </div>
  </section>
 </div>
<SabaManagerNav v-if="active&&dashboardManager" :scope="{manager:true,admin}" mode="footer"/>
 </main>
</template>

<style scoped>
.work{--ink:#193548;--soft:#516776;--edge:#d8e4e6;--teal:#08675f;background:#f1f6f7;color:var(--ink);font:15px/1.65 Tahoma,Arial,sans-serif;min-height:100vh;padding:clamp(12px,3vw,34px);box-sizing:border-box}.work *{box-sizing:border-box}.top,.line,.tabs,.top-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.top,.between{justify-content:space-between}.top h1{font-size:clamp(24px,4vw,36px);margin:0}.top p{margin:0;color:var(--soft)}.top .brand{color:var(--teal);font-weight:bold;font-size:13px}.top-actions{justify-content:flex-end}.tabs{margin:20px 0 12px}.tabs .tabOn,.primary{color:white;background:var(--teal);border-color:var(--teal)}a{color:var(--teal);text-underline-offset:3px}button,input,textarea,select{font:inherit;color:inherit}button{padding:9px 13px;border:1px solid var(--edge);background:white;cursor:pointer;border-radius:10px;min-height:40px}button:disabled{opacity:.52;cursor:default}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #08786d;outline-offset:2px}h2,h3{margin:0 0 10px}.panel,.welcome,.modal{background:#fff;border:1px solid var(--edge);padding:16px;border-radius:16px}.welcome{max-width:460px;margin:32px auto}.welcome .line{margin-top:12px}.form,.grid{display:grid;gap:12px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}label{display:grid;gap:4px;font-size:13px;font-weight:bold}input:not([type=checkbox]),textarea,select{width:100%;min-width:0;padding:8px 10px;min-height:40px;border:1px solid #afc4cb;border-radius:8px;background:#fff}textarea{resize:vertical}.filters{margin-top:12px}.filters label:first-child{min-width:min(100%,230px);flex:1}.line:has(label):not(.filters){align-items:end}.check{display:flex;align-items:center;gap:6px;min-height:40px}.board{display:grid;grid-template-columns:repeat(4,minmax(235px,1fr));gap:14px;overflow-x:auto;margin-top:16px;padding-bottom:12px;scroll-snap-type:x proximity}.lane{padding:13px;background:#e4edf0;border-radius:14px;min-height:260px;scroll-snap-align:start}.lane.target{outline:2px solid var(--teal);outline-offset:-2px}.lane h2{display:flex;justify-content:space-between;font-size:15px}.lane small,.tags span{padding:2px 7px;background:#d6e8e8;border-radius:7px}.card{background:white;border:1px solid var(--edge);border-radius:11px;padding:12px;margin:9px 0}.cardTitle{border:0;font-weight:bold;padding:5px 0;text-align:right;overflow-wrap:anywhere;width:100%}.card p,.muted,.note small{color:var(--soft);font-size:12px;margin:3px 0}.tags{display:flex;flex-wrap:wrap;gap:5px;font-size:11px}.tags .urgent{background:#fce0e3;color:#8f1b33}.tags .high{background:#fff0cd;color:#794506}.small{margin-top:10px;font-size:11px}.add{width:100%;background:transparent;text-align:right;border-style:dashed}.alert,.feedback{padding:10px 12px;border-radius:8px;background:#fce5e7;color:#842039}.feedback{background:#e3f3eb;color:#175e43}.overlay{position:fixed;inset:0;display:grid;place-items:center;background:#112b4688;z-index:1000;padding:12px}.modal{width:min(650px,100%);max-height:92dvh;overflow:auto;overscroll-behavior:contain}.list{border-top:1px solid var(--edge);margin-top:14px;padding-top:12px}.note{background:#f1f6f7;padding:8px 10px;border-radius:8px;margin-bottom:8px}.note p{white-space:pre-wrap;overflow-wrap:anywhere;margin:3px 0}.people{list-style:none;padding:0}.people li{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--edge);padding:10px 0}.people li>div,.people li>strong{flex:1;min-width:145px}.external{direction:ltr;overflow-wrap:anywhere}.list .line input:not([type=checkbox]){flex:1;min-width:100px}.list .line button{flex:none}
@media(max-width:600px){.board{grid-template-columns:repeat(4,minmax(245px,82vw))}.grid{grid-template-columns:1fr 1fr}.filters label:first-child{flex-basis:100%}.top-actions{justify-content:flex-start}.modal{padding:12px}}
</style>

