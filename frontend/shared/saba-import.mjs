import {patientWear} from './saba-pack.mjs'
import {digits,solar} from './saba-survey.mjs'
import {openDay,addProduct,sku,dayKey,dayProblem} from './saba-day.mjs'
export const headers={"کالا":["کارگاه","کد کالا","تنوع","نام مدل","واحد","برآورد سرپرست روزانه"],"روز":["کارگاه","کد کالا","تنوع","تاریخ شمسی","سالم نهایی","ضایعات","دوباره‌کاری","روز مشابه","تعداد ست در بسته","بسته کامل واقعی"],"شیفت":["کارگاه","کد کالا","تنوع","تاریخ شمسی","شیفت","مرحله","کد افراد و ماشین","دقیقه کار","سالم مرحله","ضایعات مرحله","دوباره‌کاری مرحله"],"توقف":["کارگاه","کد کالا","تنوع","تاریخ شمسی","شیفت","عامل غیربرقی","توقف غیربرقی دقیقه","دقایق کار ازدست‌رفته برق"],"اجزا":["کارگاه","کد کالا","تنوع","تاریخ شمسی","نام جزء","نیاز هر ست","تعداد سالم جزء"]}
export const legacyHeaders={"کالا":["کارگاه","کد کالا","تنوع","نام مدل","واحد","برآورد سرپرست روزانه"],"روز":["کارگاه","کد کالا","تنوع","تاریخ شمسی","سالم نهایی","ضایعات","دوباره‌کاری","نیمه‌ساخته","روز مشابه"],"شیفت":["کارگاه","کد کالا","تنوع","تاریخ شمسی","شیفت","مرحله","کد افراد و ماشین","دقیقه کار","سالم مرحله","ضایعات مرحله","دوباره‌کاری مرحله"],"توقف":["کارگاه","کد کالا","تنوع","تاریخ شمسی","شیفت","عامل","توقف واقعی دقیقه","نوع قطعی","دامنه","ساعت قطع","ساعت وصل","دقایق قطع شبکه"]}
const clean=s=>digits(s).normalize('NFKC').trim().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ')
const key=j=>j.shop+'|'+sku(j)
const reject=message=>{throw Error(message)}
function num(value,label,optional=false,max=1000000){
 if(value===''&&optional)return null
 if(!/^\d+$/.test(value)||Number(value)>max)reject(label+' باید عدد صحیح نامنفی تا '+max+' باشد.')
 return Number(value)
}
function pick(v,options,label){
 if(!options.includes(v))reject(label+' نامعتبر است.')
 return v
}
const shifts={'1':'صبح','2':'عصر','3':'شب','صبح':'صبح','عصر':'عصر','شب':'شب'}
const stages=['آماده‌سازی مواد','برش','دوخت','راسته','زیگزاگ','زیگزال / سردوز','نواردوزی','کش‌دوزی','دوخت و دکمه‌زنی','اتو','رول‌کردن','کنترل کیفیت','بسته‌بندی','سایر']
const causes=['بدون توقف','تعمیر و نگهداری','تعویض مدل','تعویض نخ','تعویض ماسوره','تعویض سوزن','پارگی نخ','تنظیم چرخ','خرابی چرخ','انتظار برش','انتظار کنترل کیفیت','انتظار مواد','تهویه و دما','سایر']
export function prepareImport(book,current,catalog){
 const next=JSON.parse(JSON.stringify(current))
 const errors=[],preview=[],models=new Set(),days=new Map(),logs=new Map(),stops=new Set()
 const jobs=new Map(next.jobs.map(j=>[key(j),j]))
 const goods=new Map(catalog.filter(g=>g.shop).map(g=>[g.shop+'|'+g.code,g]))
 const prior=new Set(Object.keys(current.daily||{}).filter(k=>{
  const d=current.daily[k]
  return d.final||d.holiday||d.rows.length||d.logs.length
 }))
 for(const title of Object.keys(headers))for(const {index,values} of book[title]||[]){
  const origin=title+' · ردیف '+index
  try{
   const v=values.map(clean),[shop,code,variant]=v
   const id=key({shop,code,variant})
   const product=goods.get(shop+'|'+code)
   if(!product)reject('کد و کارگاه در فهرست تولیدی تأیید نشده‌اند.')
   if(title==='کالا'){
    if(models.has(id))reject('کد و تنوع تکراری است.')
    if(!v[3]||v[4]!==product.basis)reject('نام یا واحد کالا با فهرست سازگار نیست.')
    const existing=jobs.get(id),estimate=num(v[5],'برآورد',true)
    const aliases=[product.name,product.model,product.alternate,existing?.name].filter(Boolean).map(clean)
    if(!aliases.includes(v[3]))reject('نام با کد همخوان نیست. نام معتبر «'+product.name+'» است.')
    if(existing){
     if(existing.unit!==v[4]||(estimate!==null&&existing.estimate!==estimate))reject('مدل موجود متفاوت است. برای تغییر، فرم پایه را ویرایش کنید.')
    }else{
     const j={shop,code,variant,name:v[3],unit:v[4],estimate,parts:[],steps:[],actual:[],logs:[],days:[]}
     next.jobs.push(j);jobs.set(id,j)
    }
    models.add(id)
   }else{
    const j=jobs.get(id)
    if(!j||j.unit!==product.basis)reject('مدل، تنوع یا واحد در برگهٔ کالا یا دفتر پیدا نشد.')
    const date=solar(v[3])
    if(!date)reject('تاریخ شمسی معتبر نیست.')
    if(prior.has(dayKey(shop,date)))reject('این روز کارگاه از قبل ثبت دارد. هیچ ردیفی جایگزین نمی‌شود.')
    const dayId=id+'|'+date
    if(title==='روز'){
     if(days.has(dayId))reject('ردیف روزانهٔ این مدل تکراری است.')
     const data={good:num(v[4],'سالم نهایی'),waste:num(v[5],'ضایعات',true),rework:num(v[6],'دوباره‌کاری',true),
      packSize:num(v[8]??'','اندازه بسته',true),packed:num(v[9]??'','بسته واقعی',true),components:[],comparable:pick(v[7],['','بله','خیر'],'روز مشابه')==='بله',source:'دفتر شیفت'}
     const d=openDay(next,shop,date)
     addProduct(d,j)
     Object.assign(d.rows.at(-1),data)
     days.set(dayId,d)
    }else{
     const d=days.get(dayId)
     if(!d)reject('ردیف متناظر در برگهٔ روز لازم است.')
     if(title==='اجزا'){
      if(j.unit!=='ست'||!v[4])reject('کالای ست و نام جزء لازم است.')
      const row=d.rows.find(r=>r.key===sku(j))
      if(row.components.some(c=>c.name===v[4]))reject('جزء تکراری است.')
      row.components.push({name:v[4],perSet:num(v[5],'نیاز هر ست'),good:num(v[6],'سالم جزء')})
      preview.push({title,index,values})
      continue
     }
     if(!Object.hasOwn(shifts,v[4]))reject('شیفت نامعتبر است.')
     const shift=shifts[v[4]],logId=dayId+'|'+shift
     if(title==='شیفت'){
      if(v[5]==='دوخت و دکمه‌زنی'&&!patientWear(product))reject('مرحلهٔ ترکیبی فقط برای لباس راحتی بیمار کارگاه ۲ است.')
      if(logs.has(logId))reject('کارگاه، تاریخ، مدل و شیفت تکراری است.')
      const l={key:sku(j),shift,stage:pick(v[5],stages,'مرحله'),staff:v[6],minutes:num(v[7],'زمان کار',false,1440),
       good:num(v[8],'سالم مرحله',true),waste:num(v[9],'ضایعات مرحله',true),rework:num(v[10],'دوباره‌کاری مرحله',true)}
      d.logs.push(l);logs.set(logId,{l,origin})
     }else{
      if(!logs.has(logId))reject('شیفت متناظر پیدا نشد.')
      if(stops.has(logId))reject('توقف تکراری برای این شیفت')
      const {l}=logs.get(logId)
      const cause=pick(v[5],causes,'عامل'),stop=num(v[6],'توقف واقعی',false,1440)
      const powerLost=num(v[7]??'','اتلاف برق',true,1440)
      if(stop+l.minutes+(powerLost??0)>1440||cause==='بدون توقف'&&stop!==0)reject('زمان کار و توقف ناسازگار است.')
      if(powerLost>0&&d.rows.find(r=>r.key===l.key)?.comparable)reject('روز با اتلاف برق مشابه نیست.')
      Object.assign(l,{cause,stop,powerLost});stops.add(logId)
     }
    }
   }
   preview.push({title,index,values})
  }catch(e){errors.push(origin+' · '+e.message)}
 }
 for(const [k,x] of logs)if(!stops.has(k))errors.push(x.origin+' · جمع توقف لازم است. نبود توقف را با صفر ثبت کنید.')
 if(!preview.length&&!errors.length)errors.push('ردیف ورودی وجود ندارد. مثال و راهنما وارد نمی‌شوند.')
 if(next.jobs.length>1)next.jobs=next.jobs.filter(j=>j.code||j.name||j.shop||j.steps.length||j.parts.length||j.days.length||j.unit||j.estimate!=null)
 if(!errors.length)for(const d of new Set(days.values())){
  const issue=dayProblem(d)
  if(issue)errors.push(d.date+' · '+issue)
 }
 if(new TextEncoder().encode(JSON.stringify(next)).length>1900000)errors.push('حجم دفتر برای ذخیرهٔ محلی بزرگ است.')
 return {errors,preview,next:errors.length?null:next,days:[...new Set(days.values())]}
}
