import {VIEW_PREFIX,unlockSnapshot,hasSaved,clearSavedViews} from './saba-saved-production-v1.mjs'
const $=id=>document.getElementById(id)
const kind=$('kind'),phrase=$('phrase'),result=$('result'),message=$('message'),unlock=$('unlock')
const statusText={approved:'تأییدشده',registered:'ثبت‌شده'}
const stageText={cut:'برش',work:'دوخت',pack:'بسته‌بندی',intermediate:'مرحله میانی',finished:'محصول نهایی'}
const categoryText={custom:'اختصاصی',urgent:'فوری',website:'سایت'}
const fa=x=>x==null?'—':typeof x==='number'?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(x):String(x).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
function el(tag,content='',cls=''){const e=document.createElement(tag);e.textContent=content;if(cls)e.className=cls;return e}
function safeHas(k){try{return hasSaved(k)}catch{return false}}
function available(){
 const has=safeHas(kind.value)
 $('availability').textContent=has?'نسخه رمزدار روی همین دستگاه موجود است.':'هنوز نسخه‌ای برای این بخش روی این دستگاه ذخیره نشده است.'
 unlock.disabled=!has
}
let generation=0
function lock(note='نسخه قفل شد.'){
 generation++;phrase.value='';result.replaceChildren();result.hidden=true;message.textContent=note;available()
}
function row(title,details,value){
 const line=el('div','','row'),left=el('div')
 left.append(el('strong',title))
 if(details)left.append(el('small',details))
 line.append(left,el('b',value))
 return line
}
function group(title,lines){
 const box=el('section','','group');box.append(el('h3',title))
 if(!lines.length)box.append(el('p','اطلاعات ثبت‌شده‌ای در این بخش از نسخه نیست.','muted'))
 else for(const ln of lines)box.append(ln)
 result.append(box)
}
function render(data){
 const stamp=new Intl.DateTimeFormat('fa-IR',{dateStyle:'long',timeStyle:'short'}).format(new Date(data.savedAt))
 result.replaceChildren(el('h2',data.kind==='plan'?'برنامه تولید ذخیره‌شده':'گزارش‌های ذخیره‌شده'),el('p','آخرین به‌روزرسانی نسخه روی دستگاه: '+stamp,'badge'),el('p','تاریخ مرجع داده‌ها: '+fa(data.today)+' · '+data.workshops.map(w=>'کارگاه '+fa(w)).join(' و ')))
 result.append(el('p','بازه: '+(data.month==='all'?'همه تاریخ‌ها':fa(data.month))))
 if(data.partial)result.append(el('p','نسخه محدود به اطلاعات موجود در زمان ذخیره است؛ بخشی از بازه یا داده‌ها ممکن است در دسترس نبوده باشد.','notice'))
 if(data.kind==='plan'){
  result.append(el('p','فقط هدف‌ها و برنامه‌های ثبت‌شده در زمان ذخیره نمایش داده می‌شوند؛ پیشنهادها و پیش‌نویس‌ها در نسخه نیستند.','muted'))
  group('هدف ماهانه',data.targets.map(t=>row(t.name,t.code+' · '+t.unit,'هدف '+fa(t.quantity)+' · تولید ثبت‌شده '+fa(t.actual))))
  group('تخصیص‌های روزانه ثبت‌شده',data.assignments.map(t=>row(t.name,fa(t.date)+' · '+t.code,fa(t.quantity)+' '+t.unit)))
  group('برنامه‌های اختصاصی',data.special.map(t=>row(t.name,fa(t.date)+' · '+(categoryText[t.category]||'اختصاصی')+(t.held?' · نیازمند بررسی':''),fa(t.quantity)+' '+t.unit)))
 }else{
  result.append(el('p','پوشش: صفحه '+fa(data.firstPage)+' تا '+fa(data.lastPage)+' از '+fa(data.pageCount)+' · فقط گزارش‌های ثبت‌شده یا تأییدشده.','muted'))
  for(const r of data.reports){
   const box=el('section','','group');box.append(el('h3','کارگاه '+fa(r.shop)+' · '+(r.date?fa(r.date):'تاریخ نامشخص')+' · '+statusText[r.status]))
   for(const x of r.rows){
    const l=row(x.name,stageText[x.stage]||'',fa(x.quantity)+' '+x.unit)
    const details=el('details');details.append(el('summary','جزئیات ثبت‌شده'))
    if(x.rollCount!==null||x.rollLengthMeters!==null)details.append(el('p','تعداد طاقه '+fa(x.rollCount)+' · قد '+fa(x.rollLengthMeters)+' متر'))
    for(const m of x.materials)details.append(el('p',m.name+' · مصرف '+fa(m.net)+' · ضایعات '+fa(m.waste)+' '+m.unit))
    if(x.materials.length||x.rollCount!==null||x.rollLengthMeters!==null)l.append(details)
    box.append(l)
   }
   result.append(box)
  }
 }
 result.hidden=false
}
async function open(){
 const pass=phrase.value,k=kind.value,id=++generation
 phrase.value='';result.replaceChildren();result.hidden=true;unlock.disabled=true;message.textContent='در حال باز کردن نسخه…'
 try{const data=await unlockSnapshot(k,pass);if(id!==generation||kind.value!==k)return;render(data);message.textContent='نسخه ذخیره‌شده باز شد.'}
 catch{if(id===generation)message.textContent='نسخه باز نشد. رمز را بررسی کنید؛ ممکن است نسخه پاک شده یا دیگر معتبر نباشد.'}
 finally{if(id===generation)available()}
}
$('unlock').addEventListener('click',open)
phrase.addEventListener('keydown',e=>{if(e.key==='Enter'&&!unlock.disabled)open()})
$('lock').addEventListener('click',()=>lock())
kind.addEventListener('change',()=>lock(''))
$('erase').addEventListener('click',()=>{if(confirm('نسخه‌های ذخیره‌شده از این دستگاه حذف شوند؟')){try{clearSavedViews();lock('نسخه‌های ذخیره‌شده حذف شدند.')}catch{lock('حذف انجام نشد.')}}})
window.addEventListener('storage',e=>{if(e.key===null||e.key?.startsWith(VIEW_PREFIX))lock('نسخه تغییر کرده یا پاک شده است.')})
window.addEventListener('pagehide',()=>lock(''))
document.addEventListener('visibilitychange',()=>{if(document.hidden)lock('نسخه قفل شد.')})
// Routes fall back to the same static shell; choose the relevant section
// using the path only, never URL parameters or private cached HTML.
kind.value=['/production/reports','/surveys'].includes(location.pathname.replace(/\/+$/,''))?'reports':safeHas('plan')?'plan':safeHas('reports')?'reports':'plan'
available()
