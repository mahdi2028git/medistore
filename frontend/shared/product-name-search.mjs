// Local name/model/description search. No network, remote index, or neural embedding service.
// Token index and BM25 full text, literal-safe regex, bounded typo correction,
// and TF-IDF character trigram similarity. Explicit attributes stay exact.
const ascii=s=>String(s??'').replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)));
export const normalizeProductName=s=>ascii(s).normalize('NFKC').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[‌‍]/g,' ').replace(/[َ-ْـ\u064B-\u065F\u0670]/g,'').replace(/[آأإ]/g,'ا').replace(/٫/g,'.').replace(/(?<=\d)[x×*](?=\d)/g,' × ').replace(/(\d)(\p{L})/gu,'$1 $2').replace(/(\p{L})(\d)/gu,'$1 $2').replace(/[^\p{L}\p{N}×.]+/gu,' ').replace(/\s+/g,' ').replace(/(^| )m[ .]*r[ .]*i(?= |$)/g,'$1mri').replace(/(^| )ام[ .]*ار[ .]*ای(?= |$)/g,'$1mri').trim();
const aliases=[['نسکافه ای','نسکافه‌ای','کرم'],['شرانگ','چرم','چرمی'],['آستر','استر','lining'],['سر زیپ','سرزیپ','زیپ کش','اسلایدر'],['شلاقی','شلا قی','شلاق'],['لیبل','برچسب','مارک'],['ام ار ای','mri','ام آر آی'],['اسلیو','sleeve'],['اطفال','کودک','بچه'],['بسته بندی','بستهبندی'],['پرفوره','سوراخدار','سوراخ دار'],['روبالشی','روکش بالش']];
const literal=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const contains=(text,term)=>new RegExp('(?:^| )'+literal(term)+'(?: |$)','u').test(text);
const tokens=s=>normalizeProductName(s).split(' ').filter(x=>x&&x!=='×'&&!['و','از','برای','ای'].includes(x));
const number=t=>/^\d+(?:\.\d+)?$/.test(t);
const identifiers=r=>[r?.code,r?.sku,r?.gtin,r?.irc_code,r?.ir_code,r?.product_code,r?.customer?.code,r?.customer?.sku].map(v=>normalizeProductName(v)).filter(Boolean);
const attrLabels=new Set(['مدل','رنگ','اندازه','جنس','ابعاد','گرماژ','ویژگی','توضیحات','وزن','وجه افتراق','model','size','color','material','description','weight']);
function allowedSpecs(r){return Array.isArray(r?.specs)?r.specs.filter(s=>attrLabels.has(normalizeProductName(s?.label))).map(s=>s.value):[];}
export function productSearchText(r){const c=r?.customer??{};return [r?.name,r?.title,r?.productName,r?.product_name,r?.model,r?.alternate,r?.variant,r?.description,r?.differentiator,r?.faceDifference,c.name,c.model,c.description,...allowedSpecs(r),...allowedSpecs(c)].filter(x=>typeof x==='string'||typeof x==='number').join(' ');}
function expand(text){const terms=new Set(tokens(text));for(const group of aliases){const forms=group.map(normalizeProductName);if(forms.some(x=>contains(text,x)))for(const x of forms)for(const word of tokens(x))terms.add(word);}return [...terms];}
function grams(x){const m=new Map();for(const t of tokens(x)){const v='^'+t+'$';for(let i=0;i<v.length-2;i++){const g=v.slice(i,i+3);m.set(g,(m.get(g)||0)+1);}}return m;}
function edit(a,b){if(Math.abs(a.length-b.length)>1)return 2;let d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){let old=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]!==b[j-1]));p=old;}}return d[b.length];}
const docCache=new WeakMap();
export function rankProducts(rows,query='',{text=productSearchText,retain=null}={}){
 const q=normalizeProductName(String(query??'').slice(0,120)),terms=[...new Set(tokens(q))].slice(0,14),all=Array.isArray(rows)?rows:[];
 if(!String(query??'').trim())return all.slice();
 const ids=new Set(all.flatMap(identifiers));const exact=all.filter(r=>identifiers(r).includes(q));
 const knownCodes=terms.filter(t=>t.length>=5&&ids.has(t));
 const selected=typeof retain==='function'?all.filter(retain):[];
 if(exact.length)return [...exact,...selected.filter(r=>!exact.includes(r))];
 if(!terms.length)return selected;
 const wordsToMatch=terms.filter(t=>!knownCodes.includes(t));
 const dimensions=[...q.matchAll(/\d+(?:\.\d+)? × \d+(?:\.\d+)?/g)].map(m=>m[0]),wordDf=new Map(),gramDf=new Map();
 const docs=all.map((r,index)=>{const codes=identifiers(r).filter(x=>x.length>=5),raw=String(text(r)??''),key=JSON.stringify([raw,codes]);let doc=docCache.get(r);if(!doc||doc.key!==key){const idSet=new Set(codes),title=normalizeProductName(raw).split(' ').filter(t=>!idSet.has(t)).join(' '),words=tokens(title),tf=new Map();for(const t of words)tf.set(t,(tf.get(t)||0)+1);for(const t of expand(title))if(!tf.has(t))tf.set(t,.6);doc={key,title,words,tf,vector:grams(title)};if(r&&typeof r==='object')docCache.set(r,doc);}for(const t of doc.tf.keys())wordDf.set(t,(wordDf.get(t)||0)+1);for(const g of doc.vector.keys())gramDf.set(g,(gramDf.get(g)||0)+1);return {r,index,...doc};});
 const n=Math.max(1,docs.length),avg=docs.reduce((s,d)=>s+d.words.length,0)/n||1,queryVector=grams(q);
 const weight=g=>Math.log(1+n/(1+(gramDf.get(g)||0)));
 function cosine(a,b){let dot=0,aa=0,bb=0;for(const [k,v] of a){const w=weight(k);aa+=(v*w)**2;dot+=v*(b.get(k)||0)*w*w;}for(const [k,v] of b){const w=weight(k);bb+=(v*w)**2;}return aa&&bb?dot/Math.sqrt(aa*bb):0;}
 const ranked=docs.flatMap(d=>{
  if(knownCodes.some(t=>!identifiers(d.r).includes(t))||wordsToMatch.filter(number).some(t=>!d.words.includes(t))||dimensions.some(dim=>!contains(d.title,dim)))return [];
  let score=0,matched=0;
  for(const t of wordsToMatch){let best=0;const tf=d.tf.get(t)||0;if(tf){const df=wordDf.get(t)||0,idf=Math.log(1+(n-df+.5)/(df+.5));best=idf*tf*2.2/(tf+1.2*(.25+.75*d.words.length/avg))+3;}else if(!/^\d/.test(t)){for(const w of d.tf.keys()){if(/^\d/.test(w))continue;if(t.length>=3&&w.startsWith(t))best=Math.max(best,2);else if(t.length>=4&&edit(t,w)<=1)best=Math.max(best,1.3);}}if(best){matched++;score+=best;}}
  if(matched!==wordsToMatch.length)return [];
  if(contains(d.title,q))score+=12;if(normalizeProductName(d.r?.name||d.r?.title||'')===q)score+=25;score+=cosine(queryVector,d.vector)*4;return [{...d,score}];
 }).sort((a,b)=>b.score-a.score||a.index-b.index).map(d=>d.r);
 // A bare sleeve lookup can also mean the catalog's patient sleeve protector.
 // This is a one-way related suggestion, not an interchangeable SKU, synonym
 // expansion, or match for a query carrying a model/size/code constraint.
 // Keep literal/fuzzy matches ahead and never add rows from outside this scope.
 const related=['استین','اسیتن'].includes(q)?docs.filter(d=>{
  const label=normalizeProductName(d.r?.name??d.r?.title??d.r?.productName??d.r?.product_name??'');
  return !ranked.includes(d.r)&&['دستپوش','دست پوش','محافظ اسیتن','کاور اسیتن'].some(term=>contains(label,term));
 }).map(d=>d.r):[];
 const results=[...ranked,...related];
 return [...results,...selected.filter(r=>!results.includes(r))];
}
