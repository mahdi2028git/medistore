import {digits,estimate,jalali,costs} from './saba-make-estimate.mjs'

const mount=document.getElementById('saba-goods')
if(mount)start(mount.attachShadow({mode:'open'}))

function start(root){
 const $=id=>root.getElementById(id)
 const el=(tag,label)=>{const x=document.createElement(tag);x.textContent=label;return x}
 const norm=s=>digits(s).toLowerCase().replace(/[ىي]/g,'ی').replace(/ك/g,'ک').replace(/(\d)x(?=\d)/g,'$1').replace(/[\s\u200c،,*×()-]/g,'')
 const fa=n=>n==null?'ثبت نشده':n.toLocaleString('fa-IR',{maximumFractionDigits:2})
 const date=s=>s.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
 const sources={master:'فهرست اصلی D1',snapshot:'گزارش تکمیلی سپیدار در D1',mongo:'سابقهٔ MongoDB صبا'}
 const fields={material:'مواد مصرفی',labor:'دستمزد',overhead:'سربار',packing:'بسته‌بندی',waste:'هزینهٔ اضافی ضایعات'}
 const times={shift:'دقیقهٔ روز مبنا',stop:'توقف اضافی غیربرقی در روز',power:'دقایق اتلاف برق خارج از نرخ مبنا',setup:'دقیقهٔ اضافه برای آماده‌سازی یا تعویض مدل',busy:'بار قطعی قبلی روی همین خط'}
 const number=(key,label)=>'<label>'+label+'<input id="'+key+'" inputmode="decimal" autocomplete="off"></label>'
 root.innerHTML=`<style>
 :host{display:block;direction:rtl;color:#16354b;font:15px/1.8 Tahoma,Arial,sans-serif;margin-bottom:14px}
 *{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}
 [hidden]{display:none!important}
 details,article{background:white;border:1px solid #cddfe5;border-radius:15px;padding:14px}
 summary{cursor:pointer;color:#08696b;font-weight:bold;font-size:17px}
 button,select,input{font:inherit;font-size:16px;padding:8px;border:1px solid #afcbd0;border-radius:9px;background:white;max-width:100%;min-height:44px}
 button{cursor:pointer;background:#08696b;color:white;padding-inline:14px;border:0}
 button:disabled{opacity:.45;cursor:default}
 input:not([type=checkbox]),select{width:100%}
 input[type=checkbox]{vertical-align:middle;accent-color:#08696b;width:19px}
 .grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));align-items:end}
 .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-block:10px}
 .pale{background:#e6f4f1;color:#145256}
 .info{background:#eef7f8;padding:12px;border-radius:12px;margin-block:10px}
 a{color:#066069}h3,p{margin:8px 0}small{display:block;color:#526676}
 .item{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid #ddebed}
 .item button{flex-shrink:0}
 @media(max-width:540px){details,article{padding:10px}.item{display:block}.item button{margin-top:6px}.grid{grid-template-columns:1fr}}
 </style>
 <details id="panel"><summary>برآورد زمان و هزینهٔ ساخت · همهٔ کالاها</summary>\n <small><a href="/dashboard/saba-capacity-survey">ثبت روزانه و برآورد تولید</a> · اکسل و چاپ گزارش</small>
 <nav style="display:flex;gap:12px;flex-wrap:wrap"><a href="/dashboard/saba-capacity-survey?workshop=1">فرم روزانه کارگاه ۱</a><a href="/dashboard/saba-capacity-survey?workshop=2">فرم روزانه کارگاه ۲</a></nav>
 <p id="status" role="status"></p>
 <div id="inside" hidden>
 <div class="bar"><button id="all">همهٔ کالاها</button><button class="pale" id="made">محصولات تولیدی</button></div>
 <div class="grid">
 <label>جستجوی کد، عنوان یا GTIN<input id="q" type="search"></label>
 <label>کارگاه<select id="shop"><option value="">همه</option><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option><option value="0">نامشخص</option></select></label>
 <label>گروه بررسی<select id="kind"><option value="">همهٔ گروه‌ها</option></select></label>
 <label>منبع<select id="source"><option value="">همهٔ منابع</option></select></label>
 </div>
 <label>انتخاب سریع محصول تولیدی از نتایج<select id="pick"></select></label>
 <p id="count" role="status"></p>
 <small>برای هر کد یک ردیف نمایش داده می‌شود. ملاک عنوان اصلی، جدول کالاهای صبا در D1 است. نام پیشین در صورت وجود برای جستجو آمده است. قیمت و موجودی خوانده نمی‌شود.</small>
 <div id="items"></div>
 <div class="bar"><button id="prev" class="pale">قبلی</button><span id="page"></span><button id="next" class="pale">بعدی</button></div>
 <p>خانواده‌های تأییدشدهٔ نیازمند کد قطعی · کارگاه ۱: کاور کفش · کارگاه ۲: ساک اسپان عرفان، اسکراب و لباس خدماتی. تا تأیید کد، برآورد ندارند.</p>
 <article id="form" hidden>
 <h3 id="title"></h3>
 <p>فقط محاسبهٔ موقت. سفارشی ثبت نمی‌شود و مواد یا ظرفیت رزرو نمی‌شود. تغییر کالا ورودی‌های قبلی را پاک می‌کند.</p>
 <div class="grid">${number('qty','تعداد سالم مورد نیاز')}<label>شروع شمسی<input id="start"></label><label>تاریخ شمسی موردنیاز<input id="due" placeholder="۱۴۰۵/۰۱/۱۲"></label></div>
 <h3>تعداد سالم واقعی در روز</h3>
 <p>تنها خروجی نهایی روزهای کامل همین کد و کارگاه را وارد کنید. هر تاریخ یک ردیف.</p>
 <div id="samples"></div><button id="sample" class="pale">افزودن روز واقعی</button>
 <div id="actual" class="info" role="status">ثبت نشده</div>
 <h3>فرض‌های برنامه و گلوگاه</h3>
 <p>برای هر مرحله، توان روزانهٔ تیم را به معادل محصول سالم نهایی وارد کنید. ظرفیت مرحله‌ها جمع نمی‌شود.</p>
 <div id="steps"></div><button id="stage" class="pale">افزودن مرحله</button>
 <div id="kit"><h3>اجزای هر ست</h3>${number('packSize','اندازهٔ تأییدشدهٔ بسته (ست، اختیاری)')}<div id="parts"></div><button id="part" class="pale">افزودن جزء</button></div>
 <p><label><input type="checkbox" id="routeOK"> تمام مراحل، اجزا و سهم واقعی منابع مشترک لحاظ شده‌اند.</label></p>
 <label>مبنای زمان<select id="mode"><option value="">انتخاب کنید</option><option value="actual">میانگین واقعی با رعایت سقف مراحل</option><option value="plan">نرخ فرضی مراحل</option></select></label>
 <h3>تقویم و زمان به دقیقه</h3>
 <label><input type="checkbox" id="setupIncluded">آماده‌سازی، تعویض نخ یا ماسوره و تنظیم چرخ در نرخ مبنا حساب شده است.</label>
 <p>فقط زمان اضافی خارج از نرخ مبنا را وارد کنید. توقف و برق همپوشان را یک بار حساب کنید. برای نبود وقفه یا بار قطعی، صفر بزنید.</p>
 <div class="grid">${Object.entries(times).map(([k,v])=>number(k,v)).join('')}</div>
 <div id="off" class="bar">تعطیل هفتگی</div>
 <label>تعطیلی‌های شمسی، جدا با ویرگول<input id="holidays" placeholder="۱۴۰۵/۰۱/۰۱، ۱۴۰۵/۰۱/۰۲"></label>
 <label><input type="checkbox" id="calendarOK"> تعطیلی‌ها و روزهای کاری را تأیید می‌کنم.</label>
 <h3>هزینهٔ ساخت هر واحد سالم</h3>
 <p>فرض هزینه برای همین تیراژ، مستقل از قیمت فروش. اگر ضایعات در مواد منظور شده، هزینهٔ اضافی آن صفر است.</p>
 <div class="grid"><label>واحد پول<select id="currency"><option value="">انتخاب کنید</option><option>ریال</option><option>تومان</option></select></label>
 ${Object.entries(fields).map(([k,v])=>number(k,v)).join('')}</div>
 <div class="info" id="result" role="status"></div>
 </article>
 </div>
 </details>`
 let rows=null,selected=null,page=0
 const form=$('form'), template=form.innerHTML
 const pageSize=12
 function render(){
  const q=norm($('q').value),shop=$('shop').value,kind=$('kind').value,source=$('source').value
  const found=rows.filter(x=>(!shop||String(x.shop||0)===shop)&&(!kind||x.kind===kind)&&(!source||x.source===source)&&
   (!q||[x.name,x.code,x.group,x.alternate,x.gtin,x.model].some(t=>norm(t).includes(q))))
  const options=found.filter(x=>x.shop)
  $('pick').replaceChildren(new Option('انتخاب برای برآورد · '+fa(options.length)+' محصول',''))
  for(const x of options)$('pick').add(new Option('کارگاه '+fa(x.shop)+' · '+x.code+' · '+x.name,x.code))
  $('pick').onchange=()=>{const x=options.find(r=>r.code===$('pick').value);if(x)choose(x)}
  $('count').textContent=fa(found.length)+' ردیف از '+fa(rows.length)+' کد یکتا'
  $('items').replaceChildren()
  for(const x of found.slice(page*pageSize,(page+1)*pageSize)){
   const wrap=el('div',''),info=el('div','')
   wrap.className='item'
   info.append(el('b',x.code+' · '+x.name))
   info.append(el('small',[x.shop?'کارگاه '+fa(x.shop):'کارگاه نامشخص',x.kind,x.group,x.unit,sources[x.source],x.active?'':'غیرفعال'].filter(Boolean).join(' · ')))
   if(x.alternate)info.append(el('small','عنوان پیشین · '+x.alternate))
   if(x.gtin)info.append(el('small',x.model+' · GTIN '+x.gtin))
   wrap.append(info)
   if(x.shop){
    const b=el('button','برآورد')
    b.dataset.code=x.code
    b.onclick=()=>choose(x)
    wrap.append(b)
   }
   $('items').append(wrap)
  }
  $('prev').disabled=!page
  $('next').disabled=(page+1)*pageSize>=found.length
  $('page').textContent=fa(page+1)+' / '+fa(Math.max(1,Math.ceil(found.length/pageSize)))
 }
 function reset(){page=0;form.hidden=true;render()}
 for(const id of ['q','shop','kind','source'])$(id).oninput=reset
 $('all').onclick=()=>{for(const id of ['q','shop','kind','source'])$(id).value='';reset()}
 $('made').onclick=()=>{$('all').click();$('kind').value='محصول تولیدی';reset()}
 $('prev').onclick=()=>{page--;render()}
 $('next').onclick=()=>{page++;render()}
 const schemas={samples:{date:'تاریخ شمسی',good:'تعداد سالم واقعی'},steps:{name:'مرحله',rate:'نرخ برنامه‌ای سالم در روز'},parts:{name:'نام جزء',need:'نیاز هر ست',good:'تأمین سالم در روز'}}
 function append(id){
  const line=el('div','')
  line.className='grid'
  for(const [k,title] of Object.entries(schemas[id])){
   const label=el('label',title),input=el('input','')
   input.name=k
   if(k==='date')input.placeholder='۱۴۰۵/۰۱/۰۱'
   else if(k!=='name')input.inputMode='numeric'
   label.append(input);line.append(label)
  }
  const remove=el('button','حذف')
  remove.className='pale'
  remove.onclick=()=>{line.remove();if(id!=='samples')$('routeOK').checked=false;calculate()}
  line.append(remove);$(id).append(line)
  if(id!=='samples')$('routeOK').checked=false
  calculate()
 }
 const numeric=v=>/^\d+(?:\.\d+)?$/.test(digits(v).trim())?Number(digits(v).trim()):null
 function read(id){
  return [...$(id).children].map(line=>Object.fromEntries([...line.querySelectorAll('input')].map(i=>[i.name,i.inputMode==='numeric'?numeric(i.value):i.value])))
 }
 function calculate(){
  const x={basis:selected.basis,mode:$('mode').value,currency:$('currency').value,start:$('start').value,due:$('due').value,
   off:[...$('off').querySelectorAll(':checked')].map(i=>+i.value),
   holidays:$('holidays').value.split(/[,،\s]+/).filter(Boolean),calendarOK:$('calendarOK').checked,routeOK:$('routeOK').checked}
  for(const k of ['qty',...costs,...Object.keys(times)])x[k]=numeric($(k).value)
  if($('setupIncluded').checked)x.setup=0
  for(const id of Object.keys(schemas))x[id]=read(id)
  const names=x.steps.map(s=>s.name.trim())
  const mixed=names.includes('دوخت و دکمه‌زنی')
  if(mixed&&(selected.shop!==2||!/^41[012]\d{4}$/.test(selected.code)||names.filter(n=>['دوخت','دوخت و دکمه‌زنی','دکمه‌زنی'].includes(n)).length!==1)){
   $('result').textContent='دوخت و دکمه‌زنی فقط یک ردیف برای لباس راحتی بیمار کارگاه ۲ است.'
   return
  }
  const r=estimate(x),a=r.actual,out=$('result')
  $('actual').textContent=a?fa(a.rate)+' '+selected.basis+' سالم در روز · '+fa(a.count)+' روز نمونه از '+date(a.from)+' تا '+date(a.until):
   x.samples.length?'تاریخ یا تعداد سالم ناقص یا تکراری است.':'ثبت نشده'
  out.replaceChildren()
  if(r.deadline)out.append(el('p','تعداد قابل تولید تا موعد '+fa(r.deadline.available)+' '+selected.basis+' · کسری '+fa(r.deadline.shortfall)+' · تا پایان روز کاری به وقت تهران، بدون رزرو یا تعهد تحویل'))
  const size=numeric($('packSize').value)
  if(selected.basis==='ست'&&Number.isSafeInteger(size)&&size>0&&r.time)
   out.append(el('p','سقف بسته از تعداد درخواستی · '+fa(Math.floor(x.qty/size))+' بستهٔ '+fa(size)+'تایی · برای عرضه، تکمیل واقعی بسته را در فرم روزانه ثبت کنید.'))
  if(r.bottleneck)out.append(el('p','گلوگاه · '+r.bottleneck+' · سقف برنامه‌ای '+fa(r.ceiling)+' '+selected.basis+' در روز'))
  out.append(el('b',r.time?fa(r.time.days)+' روز کاری · اولین تاریخ برآوردی تکمیل کل '+date(r.time.finish)+' · '+fa(r.rate)+' '+selected.basis+' در روز '+(x.mode==='actual'?'بر مبنای نمونه':'بر مبنای فرض'):
   'زمان نیازمند داده · '+r.reason))
  out.append(el('p',r.cost?'هزینهٔ هر '+selected.basis+' '+fa(r.cost.unit)+' '+x.currency+' · هزینهٔ کل '+fa(r.cost.total)+' '+x.currency:
   'هزینه نیازمند داده · '+[...(!x.currency?['واحد پول']:[]),...(r.missing||[]).map(k=>fields[k])].join('، ')))
 }
 function choose(x){
  if(selected?.code!==x.code){
   selected=x
   form.innerHTML=template
   $('title').textContent='کارگاه '+fa(x.shop)+' · '+x.code+' · '+x.name+' · '+x.basis
   $('start').value=jalali()
   $('setupIncluded').onchange=()=>{
    $('setup').disabled=$('setupIncluded').checked
    calculate()
   }
   $('packSize').value=''
   $('kit').hidden=x.basis!=='ست'
   for(const [i,name] of ['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'].entries()){
    const label=el('label',name),box=el('input','')
    box.type='checkbox';box.value=i;label.prepend(box);$('off').append(label)
   }
   $('stage').onclick=()=>append('steps')
   $('sample').onclick=()=>append('samples')
   $('part').onclick=()=>append('parts')
   form.oninput=e=>{
    if(['start','holidays'].includes(e.target.id)||$('off').contains(e.target))$('calendarOK').checked=false
    calculate()
   }
   append('steps')
   if(x.basis==='ست')append('parts')
  }
  $('pick').value=x.code
  form.hidden=false
  form.scrollIntoView({block:'start'})
 }
 $('panel').ontoggle=async()=>{
  mount.classList.toggle('expanded',$('panel').open)
  if(!$('panel').open||rows)return
  $('status').textContent='در حال دریافت فهرست صبا…'
  try{
   const response=await fetch('/api/admin/saba-planner-goods',{cache:'no-store',redirect:'error'})
   if([401,403].includes(response.status)){
    const a=el('a','ورود به مدیریت مدیتوس')
    a.href='/dashboard'
    $('status').replaceChildren('این فهرست داخلی است. ',a)
    return
   }
   if(!response.ok)throw Error()
   const data=await response.json()
   if(!Array.isArray(data.rows)||!data.rows.length)throw Error()
   rows=data.rows
   for(const k of new Set(rows.map(x=>x.kind)))$('kind').add(new Option(k,k))
   for(const [key,name] of Object.entries(sources))$('source').add(new Option(name,key))
   $('status').textContent='کالای تولیدی را انتخاب کنید. این بخش به صف سفارش متصل نیست.'
   $('inside').hidden=false
   reset()
  }catch{$('status').textContent='دریافت فهرست ممکن نشد. پنل را ببندید و باز کنید.'}
 }
 // The previous backup contains the old planner's local orders. Keep its
 // original handlers separate from the production survey and its workbook.
 const old=document.getElementById('export'),restore=document.getElementById('import')?.closest('label')
 if(old&&restore&&old.parentNode===restore.parentNode){
  const archive=el('details',''),survey=el('a','ثبت روزانه و برآورد تولید')
  survey.href='/dashboard/saba-capacity-survey'
  const links=['۱','۲'].map((label,i)=>{
   const a=el('a','فرم روزانه کارگاه '+label)
   a.href=survey.href+'?workshop='+(i+1)
   return a
  })
  old.before(survey,...links,archive)
  old.textContent='دریافت نسخهٔ قدیمی'
  archive.append(el('summary','بازیابی و نگهداری سوابق قبلی'),old,restore)
 }
 const open=()=>{
  if(location.hash==='#estimate'||location.hash==='#goods'){
   $('panel').open=true
   mount.scrollIntoView({block:'start'})
  }
 }
 window.addEventListener('hashchange',open)
 open()
}
