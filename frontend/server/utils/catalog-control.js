import {sabaGoods} from './saba-goods.js'
import {registeredCatalog} from './registered-catalog.js'
import {registrationSeed} from './registration-seed.js'
import {outerPackFor,normalizeOuterPack} from './catalog-outer-pack.mjs'
export function mergeCatalog(updates,visibility,prices){
 const seedIds=new Set(registrationSeed.map(p=>p.id))
 const base=new Map(registeredCatalog.map(p=>[p.id,p]))
 const all=new Map([...registrationSeed.map(p=>({...base.get(p.id),...p,kind:'gtin',group:base.get(p.id)?.group||'محصولات ثبت‌شده',orderable:p.registration_status==='approved',is_new:false})),...sabaGoods].map(p=>[p.id,p]))
 for(const row of updates){
  const old=all.get(row.id)
  if(old&&old.kind!=='gtin')throw Error('Catalog ID collision')
  all.set(row.id,{...old,id:row.id,kind:'gtin',name:row.name,group:old?.group||'محصولات ثبت‌شده',gtin:row.gtin,irc_code:row.irc_code,ir_code:row.ir_code,registration_status:row.status,orderable:true,is_new:!seedIds.has(row.id)})
 }
 const settings=new Map(visibility.map(x=>[x.product_id,x])),priceMap=new Map(prices.map(x=>[x.id,x.price_rial]))
 return [...all.values()].map(p=>{
  const v=settings.get(p.id),approved=p.kind==='goods'||p.registration_status==='approved',visible=approved&&(v?!!v.visible:!p.is_new),featured=visible&&p.kind==='gtin'&&(v?!!v.featured:!p.is_new)
  return {...p,visible,featured,orderable:approved&&p.orderable!==false,price_rial:priceMap.get(p.id)??null}
 })
}
const fields={name:'نام',group:'دسته‌بندی',model:'مدل',color:'رنگ',size:'اندازه',material:'جنس',usage:'نوع مصرف',sterility:'وضعیت استریل',pack:'تعداد در بسته جزئی',outer_pack:'تعداد در بسته مادر',description:'توضیحات'}
const detailKeys=['model','color','size','material','usage','sterility','pack']
export function validateProductProfile(body){
 if(!body||!Number.isSafeInteger(body.id)||body.id<=0||!body.profile||typeof body.profile!=='object'||Array.isArray(body.profile)||!Object.hasOwn(body,'price_rial'))throw Error('اطلاعات محصول نامعتبر است')
 if(Object.keys(body.profile).some(k=>!Object.hasOwn(fields,k)))throw Error('فیلد نامعتبر')
 if(body.price_rial!==null&&(!Number.isSafeInteger(body.price_rial)||body.price_rial<0||body.price_rial>1000000000000))throw Error('قیمت باید عدد صحیح ریالی و غیرمنفی باشد')
 const profile={}
 for(const k of Object.keys(fields)){
  if(!Object.hasOwn(body.profile,k))continue
  if(k==='outer_pack'){profile[k]=normalizeOuterPack(body.profile[k]);continue}
  const v=body.profile[k];if(typeof v!=='string'||v.length>(k==='description'?1500:180))throw Error('مقدار '+fields[k]+' نامعتبر است')
  const s=v.trim()
  if(/\b(?:GTIN|IRC|IR[\s_-]*CODE)\b|کد\s*(?:کالا|ثبت|محصول)|\b[0-9۰-۹٠-٩]{13,16}\b/i.test(s))throw Error('شناسه داخلی را در مشخصات مشتری وارد نکنید')
  if((k==='name'||k==='group')&&!s)throw Error(fields[k]+' نمی‌تواند خالی باشد')
  profile[k]=s
 }
 return {id:body.id,profile,price_rial:body.price_rial}
}
export function attachProfiles(rows,profiles){
 const m=new Map(profiles.map(x=>[x.product_id,x.payload]))
 return rows.map(p=>{let profile={};try{const raw=JSON.parse(m.get(p.id)||'{}');for(const k of Object.keys(fields))if(typeof raw[k]==='string')profile[k]=raw[k]}catch{}return {...p,profile}})
}

export async function readCatalog(db){
 const r=await db.batch([db.prepare('SELECT id,name,gtin,irc_code,ir_code,status FROM catalog_registration_updates'),db.prepare('SELECT product_id,visible,featured FROM catalog_visibility'),db.prepare('SELECT id,price_rial FROM products'),db.prepare('SELECT product_id,payload FROM catalog_product_profiles')])
 return attachProfiles(mergeCatalog(r[0].results,r[1].results,r[2].results),r[3].results)
}
const tokens=(s)=>s.replace(/[-–ـ]/g,' ').replace(/\s+/g,' ')
const compileTerms=terms=>terms.map(t=>[t,new RegExp('(^|[^\\p{L}])('+tokens(t)+')(?=$|[^\\p{L}])','u')])
const modelTerms=compileTerms(['کشدار','کش دار','بدون کش','اسلیو','پرفوره','دو لایه','دولایه','تک لایه','تک‌لایه','دکمه دار','زیپ دار','شیردهی','شیر دهی','نوزاد','اطفال','نوجوان','زنانه','مردانه','ساده','رزا','دریا','یکبار مصرف','یک بار مصرف'])
const colorTerms=compileTerms(['آبی نفتی','آبی روشن','آبی تیره','سرمه ای','سبز روشن','سبز تیره','صورتی روشن','صورتی','بنفش','فیروزه ای','سفید','مشکی','سیاه','خاکستری','طوسی','کرم','بژ','صدری','قرمز','زرد','نارنجی','قهوه ای','آبی','سبز'])
const materialTerms=compileTerms(['چرم مصنوعی','پلی استر ویسکوز','پلی استر','اسپان','تترون','ساتن','داکرون','کجراه','متقال','تنسل','پنبه','نایلون','چرمی','پارچه ای','کاغذی'])
export function customerProduct(p){
 const clean=v=>String(v??'').replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').trim();
 const safe=v=>clean(v).replace(/\b(?:GTIN|IRC|IR[\s_-]*CODE)\s*[:：]?\s*[A-Za-z0-9_-]+/gi,'').replace(/کد\s*(?:کالا|ثبت|محصول)\s*[:：]?\s*[0-9A-Za-z_-]+/g,'').trim();
 const name=safe(p.name),text=clean(name+' '+String(p.label??'')).replace(/‌/g,' ');
 const outer=outerPackFor(p),packLabel=outer.unit==='ست'?'اجزای هر ست':'تعداد در بسته جزئی';
 const attrs=[];
 const add=(label,value)=>{if(value)attrs.push({label,value});};
 const matchTerms=(terms)=>{let rest=tokens(text),out=[];for(const [t,re] of terms){if(re.test(rest)){out.push(t);rest=rest.replace(re,'$1 ');}}return [...new Set(out)].join('، ');};
 add('مدل',matchTerms(modelTerms));
 add('رنگ',matchTerms(colorTerms));
 const sizes=[...text.matchAll(/(?:سایز|اندازه)\s*[:：-]?\s*(آزاد|[0-9]{1,3}(?:XL)?|[XSML]{1,4}|کوچک|متوسط|بزرگ)(?![\p{L}0-9])/giu)].map(m=>m[1]);
 for(const m of text.matchAll(/(?:^|[\s(-])((?:[2-6]XL)|(?:X{1,4}L)|XS|S|M|L)(?=$|[\s),،-])/g))sizes.push(m[1]);
 for(const m of text.matchAll(/([0-9]{1,4}(?:[.٫][0-9]+)?)\s*[*×xX]\s*([0-9]{1,4}(?:[.٫][0-9]+)?)(?:\s*(cm|سانتی\s*متر|mm|میلی\s*متر|متر))?/giu))sizes.push(m[1]+'×'+m[2]+(m[3]?' '+m[3].replace(/^cm$/i,'سانتی‌متر').replace(/^mm$/i,'میلی‌متر'):''));
 const width=text.match(/عرض\s*[:：]?\s*([0-9]+(?:[.٫][0-9]+)?)(?:\s*(سانتی\s*متر|متر|متری))?/u);
 const length=text.match(/طول\s*[:：]?\s*([0-9]+(?:[.٫][0-9]+)?)(?:\s*(سانتی\s*متر|متر|متری))?/u);
 if(width)sizes.push('عرض '+width[1]+(width[2]?' '+width[2]:''));
 if(length)sizes.push('طول '+length[1]+(length[2]?' '+length[2]:''));
 add('اندازه',[...new Set(sizes.map(v=>v.trim()))].join('، '));
 add('جنس',matchTerms(materialTerms));
 const weight=text.match(/(?:^|[^0-9])([0-9]{1,3}(?:[.٫][0-9]+)?)\s*گرم(?:\s*بر\s*مترمربع)?/u);
 if(weight)add('وزن یا گرماژ درج‌شده',weight[1]+' گرم');
 const pack=clean(p.label).match(/(?:^|[،,\s])([0-9]{1,4})\s*عدد(?:[،,\s]|$)|(?:^|[،,\s])عدد\s*([0-9]{1,4})(?:[،,\s]|$)/u)||text.match(/بسته\s*([0-9]{1,4})\s*عددی/u);
 if(pack)add(packLabel,(pack[1]||pack[2])+' عدد');
 if(/غیر\s*استریل/.test(text))add('وضعیت استریل','غیراستریل');
 if(/یک\s*بار\s*مصرف/.test(text))add('نوع مصرف','یک‌بارمصرف');
 const custom=p.profile||{},specs=attrs.filter(s=>!detailKeys.some(k=>Object.hasOwn(custom,k)&&s.label===(k==='pack'?packLabel:fields[k])));
 for(const k of detailKeys)if(custom[k])specs.push({label:k==='pack'?packLabel:fields[k],value:safe(custom[k])});
 return {id:p.id,name:safe(custom.name)||name,group:safe(custom.group)||(safe(p.group)==='محصولات ثبت‌شده'?'سایر محصولات صبا':safe(p.group)),unit:safe(p.unit),orderable:p.orderable!==false,price_rial:p.price_rial??null,featured:!!p.featured,specs,outer_pack_count:outer.count,outer_pack_unit:outer.unit,description:safe(custom.description)};
}
// Cache only deterministic public projections, keyed by complete current source row.
// Every request still reads visibility, prices and profiles from D1. No stale hidden
// product, changed price or manager-only fields can be returned from this cache.
const publicProjectionCache=new Map(),PUBLIC_PROJECTION_CACHE_MAX=256
function cachedCustomerProduct(p){
 const key=JSON.stringify(p)
 let result=publicProjectionCache.get(key)
 if(!result){
  result=customerProduct(p)
  if(publicProjectionCache.size>=PUBLIC_PROJECTION_CACHE_MAX)publicProjectionCache.delete(publicProjectionCache.keys().next().value)
  publicProjectionCache.set(key,result)
 }
 // Callers historically own their projection and may decorate it; isolate cached values.
 return {...result,specs:result.specs.map(spec=>({...spec}))}
}
export function publicCatalog(rows){
 return rows.filter(p=>p.visible&&p.kind==='gtin'&&p.registration_status==='approved'&&typeof p.gtin==='string'&&p.gtin.trim()!=='').map(cachedCustomerProduct)
}
