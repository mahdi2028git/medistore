import {parseDate,jalali,digits} from './saba-make-estimate.mjs'
import {plan} from './saba-customer.mjs'
const day=86400000
const valid=v=>Number.isSafeInteger(v)&&v>=0
const fa=v=>v==null?'ثبت نشده':v.toLocaleString('fa-IR',{maximumFractionDigits:3})
const num=v=>/^\d+$/.test(digits(v).trim())?Number(digits(v).trim()):null
function work(x,d){return !x.off.includes(new Date(d).getUTCDay())&&!x.holidays.some(h=>parseDate(h)===d)}
export function backward(x,workdays){
 const due=parseDate(x.due)
 if(!due||!workdays||!x.calendarOK)return null
 for(let i=0;i<3660;i++){
  const date=due-i*day
  if(work(x,date)&&!--workdays)return jalali(date)
 }
 return null
}
export function conservative(x,s){
 if(s.problems.length||!s.r.actual||s.r.actual.count<2||!x.sampleOK||!x.loadOK)return null
 const rate=Math.min(...x.samples.map(a=>a.good))
 const limited=plan({...x,mode:'plan',steps:x.steps.map(a=>({...a,rate:Math.min(a.rate,rate)}))})
 return limited.available
}
export function batch(items){
 let last=null
 return items.map(({x,name})=>{
  const start=parseDate(x.start)
  if(!start||last===false){last=false;return {name}}
  const data={...x,start:jalali(Math.max(start,last?last+day:start))}
  const s=plan(data)
  if(!s.timed||!s.r.time||!s.t.valid||s.problems.some(reason=>!reason.includes('موعد'))){last=false;return {name}}
  last=parseDate(s.r.time.finish)
  return {name,start:data.start,finish:s.r.time.finish,state:s.state,available:s.available}
 })
}
export function scenarios(host,basket){
 host.innerHTML=`<details><summary>برنامهٔ شیفت، اضافه‌کاری و چند کالا</summary>
 <p>کمینهٔ سالم دست‌کم دو روز مشابه، با سقف مراحل، بسته و تأمین قطعی. برای مدل جدید یک روز آزمایشی بگیرید، زمان آماده‌سازی را جدا ثبت کنید و روز آزمایشی را با روز عادی مخلوط نکنید.</p>
 <label><input type="checkbox" data-k="sampleOK">نمونه‌ها با همین تیم و مدل قابل مقایسه‌اند.</label>
 <label><input type="checkbox" data-k="loadOK">بار قطعی قبلی صبا و سهم آزاد منابع در همین بازه بررسی شده‌اند.</label>
 <div class="grid"><label>دقایق اضافه‌کاری روزانه<input data-k="extra" inputmode="numeric"></label>
 <label>هزینهٔ اضافه‌کاری کل درخواست<input data-k="fee" inputmode="numeric"></label>
 <label>هزینهٔ اضافی جابه‌جایی نیرو<input data-k="transfer" inputmode="numeric"></label></div>
 <label><input type="checkbox" data-k="repeat">نرخ، شیفت و منابع آزاد در زمان اضافه تأیید شده‌اند.</label>
 <div class="info forecast"></div>
 <h4>سبد مقایسهٔ موقت</h4>
 <p>مدل‌ها به ترتیب انتخاب، هر بار یک مدل و از روز کاری بعد، اجرا می‌شوند. فقط سهم جداگانهٔ مواد و زمان هر مدل را منظور کنید. با بستن صفحه سبد پاک می‌شود.</p>
 <label><input type="checkbox" data-k="separate">این مواد و زمان قبلی در ردیف دیگری مصرف نشده‌اند.</label>
 <button class="save">افزودن مدل به مقایسه</button> <button class="clear pale">پاک کردن مقایسه</button><div class="mix"></div></details>
 <details><summary>کنترل روزانه و مقایسه با تحویل واقعی</summary>
 <p>فقط برای مقایسه روی این صفحه، با تغییر مدل یا خروج از صفحه پاک می‌شود.</p>
 <div class="grid"><label>تاریخ کنترل شمسی<input data-k="checkDate"></label><label>سالم تکمیل‌شده تا این روز<input data-k="done" inputmode="numeric"></label>
 <label>تاریخ تحویل واقعی<input data-k="actualDate"></label><label>تعداد تحویل واقعی<input data-k="delivered" inputmode="numeric"></label></div>
 <div class="checkpoint"></div><h4>خلاصهٔ سرپرست</h4><div class="brief"></div></details>`
 const q=s=>host.querySelector(s),field=k=>q('[data-k="'+k+'"]')
 let data
 const put=(box,msg)=>{const p=document.createElement('p');p.textContent=msg;box.append(p)}
 function draw(){
  if(!data)return
  const [original,s,product]=data
  const x={...original,sampleOK:field('sampleOK').checked,loadOK:field('loadOK').checked}
  const f=q('.forecast'),mix=q('.mix'),check=q('.checkpoint'),brief=q('.brief')
  for(const b of [f,mix,check,brief])b.replaceChildren()
  const time=s.timed&&s.t.valid?s.r.time:null, safe=conservative(x,s)
  put(f,'آخرین شروع مجاز طبق مدت برآوردی · '+(backward(x,time?.days)||'داده کافی نیست'))
  put(f,'تعداد محافظه‌کارانه تا موعد · '+fa(safe)+' · بدون تعهد تحویل')
  if(safe>0&&safe<x.qty&&time)put(f,'پیشنهاد مشروط دو نوبت · '+fa(safe)+' تا '+x.due+' و '+fa(x.qty-safe)+' پس از تکمیل کل و تأیید مجدد زمان ارسال')
  const extra=num(field('extra').value)
  function compare(label,r,cost){
   if(!time||!r?.time)return put(f,label+' · داده کافی نیست')
   const delta=time.days-r.time.days
   put(f,label+' · '+r.time.finish+' · '+fa(delta)+' روز صرفه‌جویی · گلوگاه '+r.bottleneck+' · هزینهٔ اضافه '+(x.currency&&valid(cost)?fa(cost)+' '+x.currency:'ثبت نشده'))
  }
  if(time)put(f,'فعلی · '+time.finish+' · '+fa(time.days)+' روز کاری · '+s.r.bottleneck)
  if(extra>0&&extra+x.shift<=1440&&field('repeat').checked&&time){
   const overtime=plan({...x,mode:'plan',shift:x.shift+extra,steps:x.steps.map(a=>({...a,rate:Math.floor((x.mode==='actual'?Math.min(a.rate,s.r.actual.rate):a.rate)*(x.shift+extra)/x.shift)}))})
   compare('اضافه‌کاری با همان نرخ دقیقه‌ای',overtime.r,num(field('fee').value))
  }else put(f,'اضافه‌کاری · نیازمند زمان و تأیید نرخ و منابع')
  compare('انتقال نیروی ماهر',s.alternative?.next,num(field('transfer').value))
  q('.save').disabled=!(field('separate').checked&&x.loadOK&&time&&!s.problems.length&&!basket.some(a=>a.code===product.code))
  for(const row of batch(basket))put(mix,row.name+' · '+(row.finish?row.start+' تا '+row.finish+' · '+row.state+' · تا موعد '+fa(row.available):'داده کافی نیست یا موعد گذشته است'))
  const d=parseDate(field('checkDate').value),done=num(field('done').value)
  const progress=d&&d>=parseDate(x.start)&&time&&!s.problems.length?plan({...x,due:jalali(d)}).available:null
  const late=progress!=null&&valid(done)&&done<progress
  put(check,progress!=null&&valid(done)?(late?'هشدار عقب‌افتادگی':'طبق برنامه یا جلوتر')+' · انتظار '+fa(progress)+' · اختلاف '+fa(done-progress):'برای کنترل، تاریخ و تعداد سالم لازم است.')
  const actual=parseDate(field('actualDate').value),delivered=num(field('delivered').value)
  put(check,actual&&valid(delivered)&&time?'اختلاف با برآورد · '+fa(delivered-x.qty)+' واحد و '+fa((actual-parseDate(time.finish))/day)+' روز تقویمی (مثبت یعنی دیرتر)':'تحویل واقعی ثبت نشده')
  put(brief,'اولویت · '+product.name+' · '+(s.problems[0]||'بررسی مواد و شروع طبق تقویم'))
  put(brief,'گلوگاه · '+(s.r.bottleneck||'ثبت نشده'))
  put(brief,'اقدام · '+(late?'علت توقف و امکان تحویل دو نوبتی را بررسی کنید.':s.alternative?'مهارت و انتقال پیشنهادی را با سرپرست بررسی کنید.':'نرخ روز و آماده بودن ابزار را کنترل کنید.'))
 }
 host.oninput=e=>{e.stopPropagation();draw()}
 q('.save').onclick=()=>{
  if(!data||q('.save').disabled)return
  basket.push({x:structuredClone(data[0]),name:data[2].name,code:data[2].code})
  field('separate').checked=false;draw()
 }
 q('.clear').onclick=()=>{basket.splice(0);draw()}
 return (...args)=>{data=args;draw()}
}