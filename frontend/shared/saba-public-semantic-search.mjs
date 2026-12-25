import {normalizeProductName} from './product-name-search.mjs'
// Deliberately product vocabulary only: arbitrary prose, names, phone/email,
// customer IDs and internal catalogue terms never leave the browser for AI.
const vocabulary=new Set('گان بیمار ساده یکبار مصرف ازاد یک بارمصرف اسلیو شلوار کلاه شان دولایه دو لایه سانتی متر روبالشی ملحفه کشدار ست نوزاد s اطفال نوجوان m شیردهی شیر دهی و روبالشتی پرفوره تک محافظ استین جراح لباس روپوش پوشش تنپوش تشک بالش روکش اتاق عمل جراحی مادر دادن تازه متولد شده کش دور با بدون سه تکه دست کودک بچه جوان بزرگ کوچک متوسط سایز اندازه ابعاد برای از در روی زیر مخصوص پزشکی بیمارستانی بیمارستان محصول پارچه یکبارمصرف بهداشتی معمولی نخی اسپان لبه سوراخ دار سوراخدار بند دکمه بسته الگوی مدل مخصوص پوشیدن مجموعه شلواری کلاهی جدا جور بیمارستان اتاق رویه ام اس لباسهای محفظه سر کودکانه بچگانه نفوذ یکسان بیمارستانی ای'.split(' '))
const cues=new Set('گان بیمار اسلیو شلوار کلاه شان روبالشی روبالشتی ملحفه کشدار ست نوزاد اطفال نوجوان شیردهی پرفوره محافظ استین جراح لباس روپوش پوشش تنپوش تشک بالش روکش جراحی کودک بچه اسپان سوراخدار'.split(' '))
function distanceOne(a,b){
 if(a===b)return true
 if(Math.abs(a.length-b.length)>1)return false
 if(a.length===b.length){const d=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])d.push(i);return d.length===1||d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]]}
 const [x,y]=a.length<b.length?[a,b]:[b,a];let i=0,j=0,skip=0;while(i<x.length&&j<y.length){if(x[i]===y[j]){i++;j++}else{j++;if(++skip>1)return false}}return true
}
export function safeSemanticQuery(raw){
 if(typeof raw!=='string'||raw.length<2||raw.length>80||/[\x00-\x1f\x7f@:/+\\]/.test(raw)||!/[\p{L}]/u.test(raw)||/[^\p{L}\p{M}\p{N}\s‌‍×*xX.،٫-]/u.test(raw))return null
 let q=normalizeProductName(raw).replace(/(\d{1,4}) در (\d{1,4})/g,'$1 × $2')
 if(/\d{5,}/.test(q))return null
 const nums=q.match(/\d+(?:\.\d+)?/g)??[]
 if(nums.length>2||(nums.length===2&&!/\d+(?:\.\d+)? × \d+(?:\.\d+)?/.test(q)))return null
 const out=[]
 for(const t of q.split(' ')){if(!t)continue;if(t==='×'||/^\d{1,4}(?:\.\d{1,2})?$/.test(t)){out.push(t);continue}
  if(vocabulary.has(t)){out.push(t==='ام'?'m':t==='اس'?'s':t);continue}
  if(t.length<4||!/^[\p{L}]+$/u.test(t))return null
  const suggestions=[...vocabulary].filter(w=>w.length>=4&&distanceOne(t,w))
  if(suggestions.length!==1)return null
  out.push(suggestions[0])
 }
 if(!out.some(x=>cues.has(x)))return null
 // Domain synonyms clarify differentiating features, not product IDs.
 return out.join(' ').replace(/(?:سوراخ دار|سوراخدار)/g,'پرفوره').replace(/کش دور/g,'کشدار').replace(/شیر دادن/g,'شیردهی').replace(/روکش بالش/g,'روبالشی').replace(/روبالشتی/g,'روبالشی').trim()
}
const contains=(text,t)=>(' '+text+' ').includes(' '+t+' ')
function compatible(q,doc){
 const t=doc.text,n=normalizeProductName(doc.name)
 // Never return a wrong explicit dimension or differentiated model as a match.
 for(const d of q.match(/\d+(?:\.\d+)? × \d+(?:\.\d+)?/g)??[])if(!contains(t,d))return false
 for(const word of ['اسلیو','پرفوره','کشدار','شیردهی','نوزاد','نوجوان','جراح'])if(contains(q,word)&&!contains(t,word))return false
 if((contains(q,'اطفال')||contains(q,'کودک')||contains(q,'بچه'))&&!contains(t,'اطفال'))return false
 for(const size of ['s','m'])if(contains(q,size)&&!contains(t,size))return false
 if(contains(q,'بدون کش')&&contains(t,'کشدار'))return false
 if((contains(q,'دو لایه')||contains(q,'دولایه'))&&!contains(t,'دو لایه')&&!contains(t,'دولایه'))return false
 if((contains(q,'ست')||contains(q,'سه تکه'))&&!n.startsWith('ست '))return false
 if(contains(q,'تک')&&n.startsWith('ست '))return false
 for(const noun of ['گان','شلوار','کلاه','شان','ملحفه','روبالشی'])if(contains(q,noun)&&!contains(t,noun)&&!(noun==='روبالشی'&&contains(t,'روبالشتی')))return false
 return true
}
const base64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function decodeVector(input,dimensions=1024){
 if(typeof input!=='string'||input.length!==Math.ceil(dimensions/3)*4)return null
 let bits=0,n=0,i=0;const out=new Int8Array(dimensions)
 for(const c of input){if(c==='=')break;const x=base64.indexOf(c);if(x<0)return null;n=(n<<6)|x;bits+=6;if(bits>=8){bits-=8;if(i>=dimensions)return null;out[i++]=(n>>bits)&255}}
 return i===dimensions?out:null
}
export function cosineVector(a,b){
 if(!a||!b||a.length!==b.length||!a.length)return null
 let aa=0,bb=0,dot=0
 for(let i=0;i<a.length;i++){const x=a[i],y=b[i];if(!Number.isFinite(x)||!Number.isFinite(y))return null;aa+=x*x;bb+=y*y;dot+=x*y}
 return aa>0&&bb>0?dot/Math.sqrt(aa*bb):null
}
export function rankSemanticIndex(index,query,vector,{threshold=.5,limit=5}={}){
 const safe=safeSemanticQuery(query)
 if(!safe||!Array.isArray(index)||!vector||vector.length!==1024)return []
 const ranked=[]
 for(const doc of index){if(!Number.isSafeInteger(doc?.id)||typeof doc.name!=='string'||typeof doc.text!=='string'||!compatible(safe,doc))continue;const score=cosineVector(vector,decodeVector(doc.vector));if(score!==null&&score>=threshold)ranked.push({id:doc.id,score})}
 ranked.sort((a,b)=>b.score-a.score||a.id-b.id)
 // Return only clearly near candidates; client intersects live public catalogue.
 return ranked.filter(x=>x.score>=ranked[0].score-.14).slice(0,Math.max(1,Math.min(5,limit))).map(x=>({id:x.id,score:Number(x.score.toFixed(4))}))
}

export function quantizeSemanticVector(v){if(!Array.isArray(v)||v.length!==1024||v.some(x=>typeof x!=='number'||!Number.isFinite(x)))return null;const max=Math.max(...v.map(Math.abs));return max>0?Int8Array.from(v,x=>Math.max(-127,Math.min(127,Math.round(x/max*127)))):null}
