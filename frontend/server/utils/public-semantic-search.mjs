import {normalizeProductName,rankProducts} from '../../shared/product-name-search.mjs'
export const model='@cf/baai/bge-m3'
const version='public-product-name-v1'
const maxText=200,maxDocs=12,dailyCalls=60,dailyBytes=30000
const words=x=>normalizeProductName(x).split(' ').filter(Boolean)
const generic=new Set(words('لباس پوشاک بیمارستانی پزشکی بیمار جراحی درمانی درمان بیمارستان مصرف محصول کالا برای و از در به یک بار'))
const anchors=new Set(words('گان شلوار کلاه شان روبالشی ملحفه ساک کیف اسکراب دستپوش روپوش پتو کاور زیرانداز ماسک'))
const explicit=new Set(words('مدل کد سایز رنگ اندازه جنس گرماژ وزن متر گرم اندازه ابعاد بسته عدد استریل غیر ضد بدون با کش کوچک بزرگ متوسط تک دو لایه اسلیو اپن پرفوره اطفال کودک نوزاد نوجوان زنانه مردانه شیردهی mri سفید ابی سبز قرمز کرم مشکی طوسی بنفش زرد نارنجی سایز xxl xl xs irc sku gtin'))
const safeDoc=x=>typeof x==='string'&&x.length>0&&x.length<=maxText&&/^[\p{L}\p{M}\p{N}\s×*.,()،‌‍\-]+$/u.test(x)
export function searchCandidates(rows,raw){
 const q=normalizeProductName(raw),terms=words(q)
 // Never infer an exact identifier, number, dimension, or named attribute.
 if(typeof raw!=='string'||raw.length>80||!/^[\p{L}\p{M}\s‌‍-]+$/u.test(raw)||terms.length<2||terms.length>8||terms.some(t=>explicit.has(t)||/^[a-z]+$/i.test(t)))return null
 const publicRows=rows.filter(r=>Number.isSafeInteger(r.id)&&r.orderable!==false&&safeDoc(r.name)&&safeDoc(r.group))
 const attrs=new Set(publicRows.flatMap(r=>(r.specs??[]).flatMap(s=>typeof s.value==='string'?words(s.value):[])))
 if(terms.some(t=>attrs.has(t)&&!anchors.has(t)&&!generic.has(t)))return null
 const vocabulary=new Set([...generic,...anchors,...publicRows.flatMap(r=>words(r.name+' '+r.group))])
 if(terms.some(t=>!vocabulary.has(t)))return null
 const anchor=terms.filter(t=>anchors.has(t))
 if(!anchor.length)return null
 const lexical=rankProducts(publicRows,q)
 if(lexical.length===1)return null
 const candidates=lexical.length?lexical:publicRows.filter(r=>anchor.every(t=>words(r.name).includes(t)))
 if(!candidates.length||candidates.length>maxDocs)return null
 return {query:q,candidates,mode:lexical.length?'rerank':'similar'}
}
export function normalizedVector(v){
 if(!Array.isArray(v)||v.length!==1024||v.some(x=>typeof x!=='number'||!Number.isFinite(x)))return null
 const n=Math.hypot(...v);if(!Number.isFinite(n)||n<=0)return null
 return v.map(x=>Math.round(x/n*1e6)/1e6)
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
export function semanticRank(scope,vectors){
 if(!scope||vectors.length!==scope.candidates.length+1)return null
 const q=vectors[0]
 if(!q||!vectors.every(v=>Array.isArray(v)&&v.length===1024))return null
 const scored=scope.candidates.map((r,i)=>({id:r.id,index:i,score:dot(q,vectors[i+1])})).sort((a,b)=>b.score-a.score||a.index-b.index)
 // Similar suggestions are demonstrably category-anchored, and separated from exact results.
 if(scope.mode==='similar')return {mode:'similar',ids:scored.filter(r=>r.score>=.60).slice(0,4).map(r=>r.id)}
 // Only rerank the existing lexical candidate set, never add or auto-select results.
 return {mode:'rerank',ids:scored.map(r=>r.id)}
}
const hash=async (s,namespace='public')=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(version+'|'+model+'|'+(namespace==='public'?'':namespace+'|')+s))),v=>v.toString(16).padStart(2,'0')).join('')
const bytes=x=>new TextEncoder().encode(x).length
const fallback={mode:'lexical',ids:[]}
export async function boundedSemanticSearch({db,ai,enabled,rows,query,now=Date.now()}){
 return boundedPreparedSemanticSearch({db,ai,enabled,scope:searchCandidates(rows,query),namespace:'public',now})
}
// Internal call only. Scope must be constructed on server from authorized catalog.
export async function boundedPreparedSemanticSearch({db,ai,enabled,scope,namespace,now=Date.now()}){
 if(enabled!=='1'||!db||typeof ai?.run!=='function'||!scope||!['rerank','similar'].includes(scope.mode)||!Array.isArray(scope.candidates)||scope.candidates.length<1||scope.candidates.length>maxDocs||typeof namespace!=='string'||!(/^(?:public|capacity-(?:1|2|all)|workshop-[12]\|[0-9A-Z-]+\|(?:cut|pack|work))$/.test(namespace)))return fallback
 const inputs=[scope.query,...scope.candidates.map(r=>r.name+' '+r.group)]
 if(inputs.some(x=>x.length>maxText))return fallback
 try{
  const keys=await Promise.all(inputs.map(s=>hash(s,namespace))),vectors=[],missing=new Map()
  for(let i=0;i<keys.length;i++){
   const row=await db.prepare('SELECT vector FROM meditoos_search_vector_cache WHERE cache_key=? AND expires>?').bind(keys[i],now).first()
   let v=null;try{v=normalizedVector(JSON.parse(row?.vector??'null'))}catch{}
   if(v)vectors[i]=v
   else{if(!missing.has(keys[i]))missing.set(keys[i],{text:inputs[i],indices:[],query:i===0});missing.get(keys[i]).indices.push(i)}
  }
  if(missing.size){
   const work=[...missing.values()],cost=work.reduce((s,v)=>s+bytes(v.text),0),day=new Date(now).toISOString().slice(0,10)
   if(cost>6000)return fallback
   // Atomically reserve before inference; failed requests are still counted.
   const quota=await db.prepare('INSERT INTO meditoos_search_budget(day,calls,input_bytes) VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET calls=calls+1,input_bytes=input_bytes+excluded.input_bytes WHERE calls<? AND input_bytes+excluded.input_bytes<=? RETURNING calls').bind(day,cost,dailyCalls,dailyBytes).first()
   if(!quota)return fallback
   // Retention bounded by date and reservation caps, no stored query text.
   await db.prepare('DELETE FROM meditoos_search_vector_cache WHERE expires<=?').bind(now).run()
   await db.prepare('DELETE FROM meditoos_search_budget WHERE day<?').bind(new Date(now-7*86400000).toISOString().slice(0,10)).run()
   let timer
   let result
   try{result=await Promise.race([ai.run(model,{text:work.map(x=>x.text)}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),2500)})])}finally{clearTimeout(timer)}
   if(!Array.isArray(result?.data)||result.data.length!==work.length)return fallback
   const validated=result.data.map(normalizedVector);if(validated.some(v=>!v))return fallback
   for(const [j,key] of [...missing.keys()].entries()){
    const item=work[j],v=validated[j];for(const index of item.indices)vectors[index]=v
    await db.prepare('INSERT INTO meditoos_search_vector_cache(cache_key,vector,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET vector=excluded.vector,expires=excluded.expires').bind(key,JSON.stringify(v),now+(item.query?1:14)*86400000).run()
   }
  }
  return semanticRank(scope,vectors)||fallback
 }catch{return fallback}
}
