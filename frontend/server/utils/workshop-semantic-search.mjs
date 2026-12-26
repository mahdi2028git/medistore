import {normalizeProductName,rankProducts} from '../../shared/product-name-search.mjs'
import {reportCatalog} from '../../shared/saba-operator-report.mjs'
import {searchCandidates,boundedPreparedSemanticSearch} from './public-semantic-search.mjs'
// Deliberately finite generic vocabulary, never raw private SKU names or free text.
// Customer/project/employee names, unknown brands, and arbitrary attributes are excluded.
const tokens=x=>normalizeProductName(x).split(' ').filter(Boolean)
const queryTerms=new Set(tokens('برش دوخت بسته بندی تولید ست گان شلوار کلاه شان روبالشی ملحفه ساک کیف اسکراب دستپوش روپوش پتو کاور زیرانداز ماسک لباس پوشاک بیمارستانی پزشکی بیمار جراحی درمانی درمان بیمارستان مصرف محصول کالا برای و از در به'))
const safeTerms=new Set([...queryTerms,...tokens('ساده پارچه ای پارچه اسپان تترون بیمارستان یک بار مصرف یکبار مصرف غیر استریل کشدار کش دار بدون کش اسلیو پرفوره سوراخدار سوراخ دار دو لایه دولایه تک لایه تکلایه دکمه دار زیپ دار شیردهی شیر دهی نوزاد اطفال کودک نوجوان زنانه مردانه سفید ابی نفتی روشن تیره سرمه سبز قرمز کرم مشکی خاکستری طوسی بنفش زرد نارنجی صورتی فیروزه گرم گرماژ متر سانتی میلی عرض طول mri ست')])
const fallback={mode:'lexical',codes:[]}
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
export function workshopSearchScope(snapshot,allowed,body){
 if(!exact(body,['shop','station','stage','query'])||!['1','2'].includes(body.shop)||!allowed.includes(body.shop)||typeof body.station!=='string'||!['','cut','pack'].includes(body.stage)||typeof body.query!=='string'||body.query.length>80||!/^[\p{L}\p{M}\s‌‍-]+$/u.test(body.query))return null
 const query=tokens(body.query)
 if(query.length<2||query.length>8||query.some(t=>!queryTerms.has(t)))return null
 // reportCatalog is the same verified snapshot and scope projection used by the native report.
 const catalog=reportCatalog(snapshot,[body.shop]),station=catalog.stations.find(s=>s.workshop===body.shop&&s.code===body.station)
 if(!station||station.rollOnly!==true&&body.stage!==''||station.rollOnly===true&&!['cut','pack'].includes(body.stage))return null
 const rows=catalog.products.filter(p=>p.choices.some(c=>c.station===station.code&&c.stage===body.stage))
 const parsed=genericProductionSearchScope(rows,body.query)
 if(!parsed)return null
 const mode=rows.find(p=>p.choices.some(c=>c.station===station.code&&c.stage===body.stage))?.choices.find(c=>c.station===station.code&&c.stage===body.stage)?.mode
 if(!['cut','pack','work'].includes(mode))return null
 return {scope:parsed,namespace:'workshop-'+body.shop+'|'+station.code+'|'+mode}
}
// Same restricted generic vocabulary for already-authorized finished product catalogs.
export function genericProductionSearchScope(rows,raw){
 if(typeof raw!=='string'||raw.length>80||!/^[\p{L}\p{M}\s‌‍-]+$/u.test(raw))return null
 const query=tokens(raw)
 if(query.length<2||query.length>8||query.some(t=>!queryTerms.has(t)))return null
 const matching=rankProducts(rows,raw)
 if(matching.length===1)return null
 const eligible=rows.flatMap(p=>{
  const parts=tokens(p.name)
  // Do not forward raw labels: only a complete known generic name, reconstructed from allowlisted tokens.
  // Numeric product size stays in the local lexical filter; not needed by embedding ranking.
  if(!parts.length||parts.some(t=>!safeTerms.has(t)&&!/^\d{1,4}(?:\.\d+)?$/.test(t)&&t!=='×'))return []
  const name=parts.filter(t=>safeTerms.has(t)).join(' ')
  return name?[{id:Number(p.code),code:p.code,name,group:'تولید کارگاه',orderable:true}]:[]
 })
 const parsed=searchCandidates(eligible,raw)
 if(!parsed)return null
 if(matching.length){
  // If any matching private/unknown name was omitted, retain lexical ordering entirely.
  if(parsed.mode!=='rerank'||parsed.candidates.length!==matching.length||matching.some(p=>!parsed.candidates.some(r=>r.code===p.code)))return null
 }else if(parsed.mode==='rerank')return null
 return parsed
}
export async function boundedWorkshopSearch({snapshot,allowed,body,db,ai,enabled,now}){
 if(enabled!=='1')return fallback
 const scoped=workshopSearchScope(snapshot,allowed,body)
 if(!scoped)return fallback
 const result=await boundedPreparedSemanticSearch({db,ai,enabled,...scoped,now})
 if(result.mode==='lexical')return fallback
 return {mode:result.mode,codes:result.ids.map(id=>scoped.scope.candidates.find(p=>p.id===id)?.code).filter(Boolean)}
}
