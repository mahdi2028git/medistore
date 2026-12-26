import {rankProducts} from './product-name-search.mjs'
import {cutBook,describeCut,cutResult} from './saba-cut.mjs'
import {scenarios} from './saba-scenarios.mjs'
import {detailView} from './saba-details.mjs'
import {film} from './saba-line.mjs'
import {plan,price,customerText} from './saba-customer.mjs'
import {digits,jalali,costs} from './saba-make-estimate.mjs'

const mount=document.getElementById('saba-goods')
if(mount)start(mount.attachShadow({mode:'open'}))

function start(root){
 const $=id=>root.getElementById(id)
 const el=(tag,label)=>{const x=document.createElement(tag);x.textContent=label;return x}
 const norm=s=>digits(s).toLowerCase().replace(/[ىي]/g,'ی').replace(/ك/g,'ک').replace(/(\d)x(?=\d)/g,'$1').replace(/[\s\u200c،,*×()-]/g,'')
 const fa=n=>n==null?'ثبت نشده':n.toLocaleString('fa-IR',{maximumFractionDigits:6})
 const date=s=>s.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
 const sources={master:'فهرست اصلی صبا',snapshot:'گزارش تکمیلی سپیدار',mongo:'سوابق قبلی صبا'}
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
 #q-choice{min-width:0}#q-results{border:1px solid #cddfe5;border-radius:9px;background:white;max-height:255px;overflow:auto;overscroll-behavior:contain;margin-top:3px}#q-list{list-style:none;padding:0;margin:0}#q-list li{padding:9px 10px;min-height:44px;border-bottom:1px solid #ddebed;cursor:pointer}#q-list li.active,#q-list li:hover{background:#e6f4f1}#q-info{padding:5px 8px}
 @media(max-width:540px){details,article{padding:10px}.item{display:block}.item button{margin-top:6px}.grid{grid-template-columns:1fr}}
 </style>
 <details id="panel"><summary>برآورد مشتری · زمان، مواد و قیمت · همهٔ کالاها</summary>\n <small><a target="_top" href="/production/reports">پرسشنامه‌ها</a> · <a target="_top" href="/production/capacity-survey">ثبت روزانه و برآورد تولید</a> · <a target="_top" href="/production/capacity-survey?monthly=1">دریافت برنامهٔ ماهانه</a> · اکسل و چاپ گزارش</small>
 <nav style="display:flex;gap:12px;flex-wrap:wrap"><a target="_top" href="/production/capacity-survey?workshop=1">فرم روزانه کارگاه ۱</a><a target="_top" href="/production/capacity-survey?workshop=2">فرم روزانه کارگاه ۲</a></nav>
 <p id="status" role="status"></p>
 <div id="inside" hidden>
 <div class="bar"><button id="all">همهٔ کالاها</button><button class="pale" id="made">محصولات تولیدی</button></div>
 <div class="grid">
 <div id="q-choice"><label for="q">جستجو و انتخاب کالا برای برآورد</label><input id="q" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="q-list" autocomplete="off" placeholder="نام، کد یا مدل کالا"><div id="q-results" hidden><ul id="q-list" role="listbox" aria-label="محصولات تولیدی"></ul><small id="q-info" role="status"></small></div></div>
 <label>کارگاه<select id="shop"><option value="">همه</option><option value="1">کارگاه ۱</option><option value="2">کارگاه ۲</option><option value="0">نامشخص</option></select></label>
 <label>گروه بررسی<select id="kind"><option value="">همهٔ گروه‌ها</option></select></label>
 <label>منبع<select id="source"><option value="">همهٔ منابع</option></select></label>
 </div>
 <p id="count" role="status"></p>
 <small>برای هر کد یک ردیف نمایش داده می‌شود. ملاک عنوان اصلی، فهرست تأییدشدهٔ صبا است. نام پیشین در صورت وجود برای جستجو آمده است. قیمت و موجودی خوانده نمی‌شود.</small>
 <div id="items"></div>
 <div class="bar"><button id="prev" class="pale">قبلی</button><span id="page"></span><button id="next" class="pale">بعدی</button></div>
 <p>خانواده‌های تأییدشدهٔ نیازمند کد قطعی · کارگاه ۱: کاور کفش · کارگاه ۲: ساک اسپان عرفان، اسکراب و لباس خدماتی. تا تأیید کد، برآورد ندارند.</p>
 <article id="form" hidden>
 <h3 id="title"></h3><div id="lineFilm"></div><div id="detailPanel"></div>
 <p>فقط محاسبهٔ موقت. سفارشی ثبت نمی‌شود و مواد یا ظرفیت رزرو نمی‌شود. تغییر کالا ورودی‌های قبلی را پاک می‌کند.</p>
 <div class="grid">${number('qty','تعداد سالم مورد نیاز')}<label>شروع شمسی<input id="start"></label><label>تاریخ شمسی موردنیاز (اختیاری)<input id="due" placeholder="۱۴۰۵/۰۱/۱۲"></label></div>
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
  <details id="inputs"><summary>مواد، خرید و برش</summary>
 <p>برای هر ماده یک ردیف با واحد ثابت وارد کنید. مصرف باید برای یک محصول کامل یا ست باشد. اگر پرت در مصرف آمده، پرت اضافه را صفر بزنید. ورودی قطعی فقط تا شروع کار منظور می‌شود. برای نبود ورودی صفر بزنید.</p>
 <div id="materials"></div><button id="materialAdd">افزودن ماده</button>
 <label><input type="checkbox" id="bomOK">فهرست کامل مواد، واحدها و مقادیر آزاد این مدل را بررسی کردم.</label>
 </details>
 <details id="cutProfile"><summary>ثبت اطلاعات برش</summary>
 <p id="cutIdentity"></p>
 <label>منبع اندازه‌ها<select id="cutSource"><option value="">انتخاب کنید</option><option>کارگاه</option><option>فرمول پایه</option></select></label>
 <p>هر ردیف برای یک قطعه با چینش مستقل است. قطعه‌های یک چینش را در یک لایه بشمارید. با ضرب آن در تعداد لایه، ظرفیت یک نوبت به دست می‌آید. برای چینش مشترک چند قطعه، زمان را در چند ردیف تکرار نکنید.</p>
 <p>ضایعات، تعداد قطعهٔ اضافه برای همین تیراژ است. یک بار به نیاز سالم اضافه می‌شود. در صورت نبود ضایعات، صفر بزنید. زمان برش‌های متوالی قبل از تولید منظور می‌شود مگر در نرخ مراحل لحاظ شده باشد.</p>
 <div id="cuts"></div><button id="cutAdd">افزودن قطعه</button>
 <div class="info" id="cutPreview" role="status" style="white-space:pre-line"></div>
 <label><input type="checkbox" id="cutOK">تمام قطعه‌ها و زمان برش بررسی شده‌اند.</label>
 <label><input type="checkbox" id="cutIncluded">زمان برش در نرخ خط منظور شده است.</label>
 <div id="cutFiles">
 <p>فقط روی دستگاه · برای نگهداری یا اصلاح بعدی، فایل رمزدار این مدل را بگیرید. فایل برش از دفتر روزانه جداست.</p>
 <label>رمز فایل برش (حداقل ۱۲ نویسه)<input id="cutPassword" type="password" maxlength="256" autocomplete="new-password"></label>
 <button id="cutSave">دریافت فایل رمزدار برش</button>
 <label>باز کردن فایل برش همین کارگاه و کالا<input id="cutLoad" type="file" accept=".saba"></label>
 <p id="cutNotice" role="status"></p><div id="cutPending" style="white-space:pre-line"></div>
 <button hidden id="cutApply">تأیید و اعمال ردیف‌های فایل</button>
 </div>
 </details>
 <details id="crew"><summary>چیدمان شیفت و مقایسهٔ نیروی جایگزین</summary>
 <label>نام شیفت تکرارشونده<input id="shiftName"></label>
 <p>در هر مرحلهٔ بالا کد افراد و چرخ‌های فعال را با ویرگول وارد کنید. برای کار دستی «دستی» بنویسید. هر کد فقط در یک مرحلهٔ همزمان مجاز است.</p>
 <label><input type="checkbox" id="teamOK">حضور نفرات، مهارت و آزاد بودن دستگاه‌های سالم در این شیفت تأیید شد.</label>
 <p>برای آزمودن انتقال یک نفر از مرحلهٔ آزاد به گلوگاه، نرخ سنجیدهٔ هر دو تیم بعد از انتقال را با همان ماشین‌ها وارد کنید. نرخ فرضی فقط برای مقایسه است.</p>
 <div class="grid"><label>کد نفر چندمهارته<input id="move"></label>${number('afterFrom','نرخ روزانهٔ تیم مبدأ پس از انتقال')}${number('afterTo','نرخ روزانهٔ گلوگاه پس از انتقال')}</div>
 <label><input type="checkbox" id="moveOK">مهارت فرد در مقصد و کفایت چرخ‌های موجود را بررسی کردم.</label>
 </details>
 <h3>تکمیل و تحویل</h3>
 <p>زمان اضافی کل درخواست را به دقیقهٔ کاری بنویسید. برای زمان منظورشده در نرخ یا نبود زمان اضافه، صفر وارد کنید. زمان ارسال در روزهای کاری همین تقویم محاسبه می‌شود.</p>
 <div class="grid">${number('qc','کنترل کیفیت')}${number('wrap','بسته‌بندی')}${number('dispatch','ارسال تا تحویل')}</div>
 <div class="grid"><label>مبنای داده‌ها<select id="evidence"><option value="">انتخاب کنید</option><option value="confirmed">تأییدشده برای همین مدل و تیم</option><option value="scenario">سناریوی فرضی</option></select></label>
 <label>مرجع نرخ، مواد و زمان (داخلی)<input id="reference"></label></div>
<h3>هزینهٔ ساخت هر واحد سالم</h3>
 <p>فرض هزینه برای همین تیراژ، مستقل از قیمت فروش. اگر ضایعات در مواد منظور شده، هزینهٔ اضافی آن صفر است.</p>
 <div class="grid"><label>واحد پول<select id="currency"><option value="">انتخاب کنید</option><option>ریال</option><option>تومان</option></select></label>
 ${Object.entries(fields).map(([k,v])=>number(k,v)).join('')}</div>
 <details id="sale"><summary>قیمت پیشنهادی مشتری</summary>
 <p>همهٔ مبالغ به واحد پول انتخابی بالا هستند. هزینهٔ بسته‌بندی در ساخت است. قیمت دستی هر واحد شامل بسته‌بندی است. هزینه ارسال، تخفیف و مالیات را برای کل درخواست وارد کنید؛ نبود هر مورد را با صفر تأیید کنید.</p>
 <div class="grid">
 <label>روش تعیین قیمت<select id="pricing"><option value="">انتخاب کنید</option><option value="markup">درصد افزوده روی بهای ساخت</option><option value="margin">درصد حاشیه سود از قیمت فروش</option><option value="manual">قیمت دستی مدیر</option></select></label>
 ${number('profit','درصد قبل از تخفیف')}${number('manual','قیمت دستی هر واحد')}${number('freight','هزینهٔ ارسال')}${number('discount','تخفیف کل')}${number('tax','مبلغ مالیات')}
 <label>اعتبار قیمت تا تاریخ شمسی<input id="validUntil"></label>
 </div>
 <label><input type="checkbox" id="costOK">بهای ساخت این مدل را برای قیمت‌گذاری تأیید می‌کنم.</label>
 </details>
 <h3>جمع‌بندی داخلی</h3>
 <div class="info" id="result" role="status"></div>
 <div id="scenarios"></div>
 <textarea style="width:100%;font:inherit" readonly hidden id="offer" rows="7" aria-label="نسخه مشتری"></textarea>
 <button id="copyQuote" disabled>کپی پیشنهاد قیمت مشتری</button><span id="copyStatus"></span>
 </article>
 </div>
 </details>`
 let rows=null,selected=null,page=0
 const form=$('form'), template=form.innerHTML
 const pageSize=12
 let pickerRows=[],pickerActive=-1,pickerOpen=false
 function closePicker(){pickerOpen=false;pickerActive=-1;$('q-results').hidden=true;$('q').setAttribute('aria-expanded','false');$('q').removeAttribute('aria-activedescendant')}
 function choosePicker(item){if(!item)return;closePicker();choose(item)}
 function renderPicker(){
  const list=$('q-list'),shown=pickerRows.slice(0,100);list.replaceChildren()
  $('q-results').hidden=!pickerOpen;$('q').setAttribute('aria-expanded',String(pickerOpen));$('q').removeAttribute('aria-activedescendant')
  if(!pickerOpen)return
  shown.forEach((item,index)=>{const li=el('li','کارگاه '+fa(item.shop)+' · '+item.code+' · '+item.name);li.id='q-option-'+index;li.setAttribute('role','option');li.setAttribute('aria-selected',String(index===pickerActive));li.classList.toggle('active',index===pickerActive);li.onmousedown=e=>e.preventDefault();li.onclick=()=>choosePicker(item);list.append(li)})
  $('q-info').textContent=!shown.length?'کالای تولیدی مطابق یافت نشد.':pickerRows.length>shown.length?'برای کالاهای دیگر جستجو کنید.':''
  if(pickerActive>=0&&shown[pickerActive])$('q').setAttribute('aria-activedescendant','q-option-'+pickerActive)
 }
 function openPicker(){pickerOpen=true;renderPicker()}
 $('q').onfocus=openPicker;$('q').onclick=openPicker
 $('q').onblur=()=>setTimeout(()=>{if(root.activeElement!==$('q'))closePicker()},160)
 $('q').onkeydown=event=>{
  if(event.key==='Escape'){event.preventDefault();closePicker();return}
  if(event.key==='Tab'){closePicker();return}
  const count=Math.min(100,pickerRows.length)
  if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();pickerOpen=true;if(count)pickerActive=event.key==='ArrowDown'?(pickerActive+1)%count:pickerActive<=0?count-1:pickerActive-1;renderPicker();if(pickerActive>=0)$('q-option-'+pickerActive)?.scrollIntoView({block:'nearest'});return}
  if(event.key==='Enter'&&pickerOpen){event.preventDefault();if(pickerActive>=0)choosePicker(pickerRows[pickerActive])}
 }
 document.addEventListener('pointerdown',event=>{if(pickerOpen&&!event.composedPath().includes($('q-choice')))closePicker()})
 function render(){
  const q=$('q').value,shop=$('shop').value,kind=$('kind').value,source=$('source').value
  const found=rankProducts(rows.filter(x=>(!shop||String(x.shop||0)===shop)&&(!kind||x.kind===kind)&&(!source||x.source===source)),q)
  const options=found.filter(x=>x.shop)
  pickerRows=options;pickerActive=-1;renderPicker()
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
 function reset(){page=0;render()}
 $('q').oninput=()=>{pickerOpen=true;reset()}
 for(const id of ['shop','kind','source'])$(id).oninput=()=>{closePicker();reset()}
 $('all').onclick=()=>{for(const id of ['q','shop','kind','source'])$(id).value='';reset()}
 $('made').onclick=()=>{$('all').click();$('kind').value='محصول تولیدی';reset()}
 $('prev').onclick=()=>{page--;render()}
 $('next').onclick=()=>{page++;render()}
 const schemas={samples:{date:'تاریخ شمسی',good:'تعداد سالم واقعی'},steps:{name:'مرحله',rate:'نرخ سالم تیم در روز',people:'کد نفرات حاضر',tools:'کد چرخ فعال یا دستی'},
 materials:{name:'نام یا کد ماده',unit:'واحد',per:'مصرف هر واحد',extra:'پرت اضافی کل',free:'موجودی آزاد',incoming:'ورودی قطعی',arrival:'ورود شمسی',lot:'اندازه بستهٔ خرید'},
 cuts:{name:'نام قطعه',each:'قطعه در هر محصول یا ست',layout:'قطعه در هر چینش تک‌لایه',layers:'تعداد لایه',waste:'ضایعات کل تیراژ (قطعه)',minutes:'دقیقه در هر نوبت',width:'عرض الگو (سانتی‌متر، اختیاری)',length:'طول الگو (سانتی‌متر، اختیاری)'},parts:{name:'نام جزء',need:'نیاز هر ست',good:'تأمین سالم در روز'}}
 const basket=[]
 let drawScenarios=()=>{}
 let refreshFilm=()=>{},refreshDetails=()=>{}
 let reviewCut=()=>{}
 function append(id,values){
  const line=el('div','')
  line.className='grid'
  for(const [k,title] of Object.entries(schemas[id])){
   const label=el('label',title),input=el('input','')
   input.name=k
   if(values)input.value=values[k]??''
   if(id==='cuts'&&k==='name')input.maxLength=80
   if(id==='cuts'&&['minutes','width','length'].includes(k))input.inputMode='decimal'
   else if(k==='date')input.placeholder='۱۴۰۵/۰۱/۰۱'
   else if(!['name','people','tools','unit','arrival'].includes(k))input.inputMode='numeric'
   label.append(input);line.append(label)
  }
  const remove=el('button','حذف')
  remove.className='pale'
  remove.onclick=()=>{
   if(id==='cuts'&&!confirm('این قطعه از پیش‌نویس برش حذف شود؟'))return
   if(id==='cuts')$('cutOK').checked=false
   line.remove();if(id==='steps')$('lineFilm').querySelector('details').open=false;if(id!=='samples')$('routeOK').checked=false;calculate()}
  line.append(remove);$(id).append(line)
  if(id==='cuts')$('cutOK').checked=false
  if(id!=='samples')$('routeOK').checked=false
  if(!values)calculate()
 }
 const numeric=v=>/^\d+(?:\.\d+)?$/.test(digits(v).replace('٫','.').trim())?Number(digits(v).replace('٫','.').trim()):null
 function read(id){
  return [...$(id).children].map(line=>Object.fromEntries([...line.querySelectorAll('input')].map(i=>[i.name,['numeric','decimal'].includes(i.inputMode)?(numeric(i.value)??(id==='cuts'&&i.value.trim()?NaN:null)):i.value])))
 }
 function calculate(){
  const x={basis:selected.basis,mode:$('mode').value,currency:$('currency').value,start:$('start').value,due:$('due').value,
   off:[...$('off').querySelectorAll(':checked')].map(i=>+i.value),
   holidays:$('holidays').value.split(/[,،\s]+/).filter(Boolean),calendarOK:$('calendarOK').checked,routeOK:$('routeOK').checked}
  for(const k of ['qty',...costs,...Object.keys(times)])x[k]=numeric($(k).value)
  if($('setupIncluded').checked)x.setup=0
  for(const id of Object.keys(schemas))x[id]=read(id)
  for(const k of ['bomOK','teamOK','moveOK','costOK','cutOK','cutIncluded'])x[k]=$(k).checked
  for(const k of ['profit','manual','tax','discount','freight','afterFrom','afterTo','qc','wrap','dispatch'])x[k]=numeric($(k).value)
  for(const k of ['shiftName','move','reference','pricing','validUntil'])x[k]=$(k).value
  x.size=numeric($('packSize').value)
  x.source=$('evidence').value
  $('offer').value='';$('offer').hidden=true;$('copyQuote').disabled=true
  x.cutSource=$('cutSource').value
  const preview=x.cuts.map(c=>cutResult(c,x.qty))
  const duplicates=new Set(x.cuts.map(c=>norm(c.name))).size!==x.cuts.length
  const complete=x.cutSource&&preview.length&&!duplicates&&preview.every(c=>!c.missing.length)
  $('cutOK').disabled=!complete
  if(!complete)x.cutOK=$('cutOK').checked=false
  $('cutPreview').textContent=[x.cutSource?'منبع · '+x.cutSource:'منبع برش ثبت نشده',duplicates?'نام قطعه تکراری است.':'',...preview.map(describeCut)].filter(Boolean).join('\n')
  reviewCut()
  const names=x.steps.map(s=>s.name.trim())
  const mixed=names.includes('دوخت و دکمه‌زنی')
  if(mixed&&(selected.shop!==2||!/^41[012]\d{4}$/.test(selected.code)||names.filter(n=>['دوخت','دوخت و دکمه‌زنی','دکمه‌زنی'].includes(n)).length!==1)){
   $('scenarios').hidden=true
   $('result').textContent='دوخت و دکمه‌زنی فقط یک ردیف برای لباس راحتی بیمار کارگاه ۲ است.'
   return
  }
  $('scenarios').hidden=false
  const summary=plan(x),r=summary.r,a=r.actual,out=$('result')
  $('actual').textContent=a?fa(a.rate)+' '+selected.basis+' سالم در روز · '+fa(a.count)+' روز نمونه از '+date(a.from)+' تا '+date(a.until):
   x.samples.length?'تاریخ یا تعداد سالم ناقص یا تکراری است.':'ثبت نشده'
  out.replaceChildren()
  refreshDetails(x,summary)
  drawScenarios(x,summary,selected)
  const proposed=price(x,r)
  const quote=customerText(selected,x,proposed,summary)
  $('offer').value=quote
  $('offer').hidden=!quote
  $('copyQuote').disabled=!quote
  $('copyStatus').textContent=''
  const line=msg=>out.append(el('p',msg))
  out.append(el('b',summary.state+' · '+(x.source==='confirmed'&&x.reference.trim()?'طبق ورودی تأییدشده':'سناریوی تأییدنشده')))
  if(summary.problems.length)line('نیازمند بررسی · '+summary.problems.join('، '))
  if(summary.available!=null&&x.cutOK){
   line('سقف مشروط تحویل تا موعد '+fa(summary.available)+' '+selected.basis+' · کسری '+fa(x.qty-summary.available)+(selected.basis==='ست'?' · '+fa(summary.available/x.size)+' بستهٔ کامل':''))
  }
  if(r.time&&summary.timed&&x.cutOK&&!summary.t.conflict)line('زمان مشروط با فرض تأمین پیش از شروع · '+fa(r.time.days)+' روز کاری · '+date(r.time.finish))
  if(!x.due.trim())line('برای مقایسه با موعد، تاریخ موردنیاز را وارد کنید.')
  if(a)line('منبع عملکرد · ثبت دستی '+fa(a.count)+' روز همین مدل · '+x.reference)
  for(const m of summary.materials)line(m.name+' ('+m.unit+') · نیاز کل '+fa(m.gross)+' · آزاد '+fa(m.free)+' · ورودی قابل استفاده '+fa(m.arrived)+' · کسری '+fa(m.shortage)+' · خرید برآوردی '+fa(m.buy)+(m.packs==null?' بدون گرد کردن بسته':' در '+fa(m.packs)+' بسته'))
  if(summary.cuts.length)line('برش · '+(x.cutSource||'منبع ثبت نشده')+' · '+(x.cutOK?'تأیید کارگاه':'پیش‌نمایش'))
  for(const c of summary.cuts)line(describeCut(c))
  const t=summary.t
  if(t.valid){
   line('شیفت '+x.shiftName+' · '+fa(t.staff)+' نفر و '+fa(t.machines)+' دستگاه')
   for(const s of t.stages)line(s.name+' · '+fa(s.people.length)+' نفر ('+s.people.join('، ')+') · '+fa(s.tools.length)+' دستگاه · نرخ '+fa(s.rate))
  }
  const alt=summary.alternative
  if(alt)line('مقایسهٔ فرضی در همین شیفت · انتقال '+alt.person+' از '+alt.from.name+' به '+alt.to.name+' · نفرات جدید '+fa(alt.from.people.length-1)+' و '+fa(alt.to.people.length+1)+' · سقف روز از '+fa(r.ceiling)+' به '+fa(alt.next.ceiling)+' · پایان فرضی '+date(alt.next.time.finish))
  else line('بهبود چیدمان اثبات نشده است. نرخ هر دو تیم و امکان انتقال نیروی ماهر به گلوگاه را بررسی کنید.')
  if(proposed)line((proposed.manual?'قیمت دستی مدیر':'قیمت پیشنهادی')+' · پایه هر واحد '+fa(proposed.base)+' · کل نهایی '+fa(proposed.total)+' '+x.currency+(quote?'':' · تاریخ اعتبار را تکمیل کنید.'))
  else line('قیمت آماده نیست. روش، مبالغ و تأیید بهای ساخت یا قیمت دستی را بررسی کنید.')
  out.append(el('h4','زمان تولید با ورودی‌های موجود و هزینهٔ ساخت'))
  if(!x.cutOK)line('برش هنوز تأیید نشده است. زمان و خروجی زیر فقط برای مراحل دارای داده است.')
  if(r.deadline&&!summary.t.conflict)out.append(el('p','تعداد قابل تولید تا موعد '+fa(r.deadline.available)+' '+selected.basis+' · کسری '+fa(r.deadline.shortfall)+' · تا پایان روز کاری به وقت تهران، بدون رزرو یا تعهد تحویل'))
  const size=numeric($('packSize').value)
  if(selected.basis==='ست'&&Number.isSafeInteger(size)&&size>0&&r.time)
   out.append(el('p','سقف بسته از تعداد درخواستی · '+fa(Math.floor(x.qty/size))+' بستهٔ '+fa(size)+'تایی · برای عرضه، تکمیل واقعی بسته را در فرم روزانه ثبت کنید.'))
  if(summary.t.conflict)return
  if(r.bottleneck)out.append(el('p','گلوگاه · '+r.bottleneck+' · سقف برنامه‌ای '+fa(r.ceiling)+' '+selected.basis+' در روز'))
  out.append(el('b',r.time?fa(r.time.days)+' روز کاری · پایان برآوردی این مراحل '+date(r.time.finish)+' · '+fa(r.rate)+' '+selected.basis+' در روز '+(x.mode==='actual'?'بر مبنای نمونه':'بر مبنای فرض'):
   'زمان نیازمند داده · '+r.reason))
  out.append(el('p',r.cost?'هزینهٔ هر '+selected.basis+' '+fa(r.cost.unit)+' '+x.currency+' · هزینهٔ کل '+fa(r.cost.total)+' '+x.currency:
   'هزینه نیازمند داده · '+[...(!x.currency?['واحد پول']:[]),...(r.missing||[]).map(k=>fields[k])].join('، ')))
 }
 function choose(x){
  if(selected?.code!==x.code||selected?.shop!==x.shop){
   if(selected&&$('cuts').children.length&&!confirm('با تغییر مدل، پیش‌نویس برش روی صفحه پاک می‌شود. اگر فایل رمزدار نگرفته‌اید ابتدا آن را ذخیره کنید. تغییر مدل انجام شود؟')){
    form.hidden=false;return
   }
   selected=x
   form.innerHTML=template
   refreshFilm=film($('lineFilm'),x,()=>$('routeOK').checked?read('steps').map(s=>s.name):[])
   drawScenarios=scenarios($('scenarios'),basket)
   refreshDetails=detailView($('detailPanel'),x,()=>{
    const panel=$('lineFilm').querySelector('details')
    if(panel.open)refreshFilm()
    else panel.open=true
    panel.scrollIntoView({block:'nearest'})
   })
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
    box.type='checkbox';box.value=i;box.checked=i===4||i===5;label.prepend(box);$('off').append(label)
   }
   $('materialAdd').onclick=()=>append('materials')
   $('cutIdentity').textContent='کارگاه '+fa(x.shop)+' · '+x.code+' · '+x.name+' · '+x.basis
   reviewCut=cutBook($('cutProfile'),x,()=>({rows:read('cuts'),qty:numeric($('qty').value),source:$('cutSource').value}),(rows,source)=>{
    $('cuts').replaceChildren()
    $('cutSource').value=source
    for(const row of rows)append('cuts',row)
    $('cutIncluded').checked=false
    calculate()
   })
   $('cutAdd').onclick=()=>append('cuts')
   $('copyQuote').onclick=async()=>{
    const value=$('offer').value
    if(!value)return
    try{await navigator.clipboard.writeText(value);$('copyStatus').textContent='نسخه مشتری کپی شد.'}
    catch{$('offer').select();$('copyStatus').textContent='متن انتخاب شد. آن را کپی کنید.'}
   }
   $('stage').onclick=()=>{$('lineFilm').querySelector('details').open=false;append('steps')}
   $('sample').onclick=()=>append('samples')
   $('part').onclick=()=>append('parts')
   form.oninput=e=>{
    if(e.target.closest('#materials'))$('bomOK').checked=false
    if(e.target.closest('#cuts')||['qty','cutSource'].includes(e.target.id))$('cutOK').checked=false
    if(e.target.id==='qty'&&$('cuts').children.length){
     for(const input of $('cuts').querySelectorAll('input[name=waste]'))input.value=''
     $('cutNotice').textContent='تیراژ تغییر کرد. ضایعات این تعداد را دوباره وارد کنید.'
    }
    if(e.target.id==='routeOK')refreshFilm()
    if(e.target.closest('#steps')){$('routeOK').checked=false;$('lineFilm').querySelector('details').open=false;$('teamOK').checked=false;$('moveOK').checked=false}
    if([...costs,'currency'].includes(e.target.id))$('costOK').checked=false
    if(['start','holidays'].includes(e.target.id)||$('off').contains(e.target))$('calendarOK').checked=false
    calculate()
   }
   append('steps')
   if(x.basis==='ست')append('parts')
  }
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
  survey.href='/production/capacity-survey'
  const links=['۱','۲'].map((label,i)=>{
   const a=el('a','فرم روزانه کارگاه '+label)
   a.href=survey.href+'?workshop='+(i+1)
   return a
  })
  const hub=el('a','پرسشنامه‌ها')
  hub.href='/production/reports'
  old.before(hub,survey,...links,archive)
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
