// Static, device-local read-only production snapshots. No API data is cached.
// All report/plan content (including date, workshop, scope) is inside AES-GCM.
export const VIEW_PREFIX='saba:production:saved-view:v1:'
export const REVOCATION_KEY=VIEW_PREFIX+'revision'
export const VIEW_CACHE='saba-saved-view-shell-v1'
export const VIEW_HTML='/saba-saved-production.html'
export const VIEW_MODULE='/saba-saved-production-v1.mjs'
export const VIEW_SCRIPT='/saba-saved-viewer-v1.mjs'
const version=1, maxBytes=1_500_000, maxRows=2500
const encoder=new TextEncoder()
const decoder=new TextDecoder('utf-8',{fatal:true})
const kinds=['plan','reports']
const shop=x=>['1','2'].includes(String(x))?String(x):null
const month=x=>typeof x==='string'&&/^14\d{2}\/(?:0[1-9]|1[0-2])$/.test(x)?x:null
const day=x=>typeof x==='string'&&/^14\d{2}\/(?:0[1-9]|1[0-2])\/(?:0[1-9]|[12]\d|3[01])$/.test(x)?x:null
const scopeDate=x=>day(x)||month(x)||null
const count=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1_000_000_000?x:null
const positive=x=>Number.isSafeInteger(x)&&x>0&&x<=1_000_000_000
const str=(x,max=200)=>typeof x==='string'?x.slice(0,max):''
const asArray=x=>Array.isArray(x)?x:[]
const unit=x=>str(x,20)||'—'
const name=x=>str(x?.name)||str(x?.code,40)||'نام نامشخص'
const code=x=>str(x?.code,48)
const key=x=>[code(x),unit(x?.unit)].join('|')
const unique=x=>[...new Set(x)]
const allowedList=x=>unique(asArray(x).map(shop).filter(Boolean))
const validType=k=>kinds.includes(k)
export const viewKey=k=>{if(!validType(k))throw Error('kind');return VIEW_PREFIX+k}
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
const unb64=s=>{if(typeof s!=='string'||s.length>Math.ceil((maxBytes+32)/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('bytes');return Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
const randomHex=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const revisionOK=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
export function passwordOK(x){return typeof x==='string'&&x.length>=16&&x.length<=256&&new Set([...x.replace(/\s/g,'')]).size>=10}
function cleanBase(kind,today,workshops,stamp){
 if(!day(today)||!workshops.length||!validType(kind))throw Error('scope')
 return {v:version,kind,savedAt:stamp??new Date().toISOString(),today,workshops}
}
// Only the last server-confirmed target calendar state, not the editable draft
// rows, proposed targets, advisory schedule, or catalog. Scope is preverified.
export function planSnapshot(state,allowed,stamp){
 const s=shop(state?.shop),m=month(state?.month)
 if(!s||!m||!allowedList(allowed).includes(s)||!Array.isArray(state?.rows)||!Array.isArray(state?.targets))throw Error('scope')
 const base=cleanBase('plan',state.today,[s],stamp)
 if(state.rows.length>maxRows||state.targets.length>maxRows||asArray(state.specialRows).length>maxRows)throw Error('limit')
 const targets=state.targets.flatMap(r=>count(r?.quantity)===null||!code(r)?[]:[{code:code(r),name:name(r),unit:unit(r.unit),quantity:count(r.quantity),actual:count(r.actual)}])
 const byKey=new Map(targets.map(r=>[key(r),r]))
 const assignments=state.rows.flatMap(r=>!day(r?.date)||r.date.slice(0,7)!==m||!positive(r.quantity)||!code(r)?[]:[{date:r.date,code:code(r),name:byKey.get(key(r))?.name||name(r),unit:unit(r.unit),quantity:r.quantity}])
 const special=asArray(state.specialRows).flatMap(r=>!day(r?.date)||r.date.slice(0,7)!==m||!positive(r.quantity)||!code(r)?[]:[{date:r.date,code:code(r),name:name(r),unit:unit(r.unit),quantity:r.quantity,category:['custom','urgent','website'].includes(r.category)?r.category:'custom',held:r.held===true}])
 if(!targets.length&&!assignments.length&&!special.length)throw Error('empty')
 return {...base,month:m,revision:Number.isSafeInteger(state.revision)&&state.revision>=0?state.revision:null,targets,assignments,special,partial:!!(state.stale||state.receiptIssue||state.specialIssue||state.catalogIssue)||assignments.length!==state.rows.length||targets.length!==state.targets.length||special.length!==asArray(state.specialRows).length}
}
function reportRow(r){
 if(!r||(count(r.quantity)===null&&r.quantity!==null)||!str(r.name)&&!code(r))return null
 const stage=['cut','work','pack','intermediate','finished'].includes(r.stage)?r.stage:null
 const materials=asArray(r.materials).slice(0,40).map(x=>({name:name(x),unit:unit(x?.unit),net:count(x?.net),waste:count(x?.waste)}))
 return {name:name(r),quantity:count(r.quantity),unit:unit(r.unit),stage,materials,rollCount:count(r.rollCount),rollLengthMeters:count(r.rollLengthMeters)}
}
// Only approved/registered, in authorized workshops. IDs never enter the
// projection. A bounded collection may include multiple explicitly selected pages.
export function reportsSnapshot(source,allowed,stamp){
 const listed=allowedList(source?.allowed),verified=allowedList(allowed)
 if(!listed.length||listed.some(x=>!verified.includes(x))||!Array.isArray(source?.reports)||source.filter!=='visible')throw Error('scope')
 const selected=source.selectedShop==null||source.selectedShop===''?null:shop(source.selectedShop)
 if(source.selectedShop&&!selected||selected&&!listed.includes(selected))throw Error('scope')
 const workshops=selected?[selected]:listed
 const base=cleanBase('reports',source.today,workshops,stamp)
 const m=source.month==='all'?'all':month(source.month)
 if(!m||source.reports.length>maxRows)throw Error('limit')
 const pageCount=Number.isSafeInteger(source.pageCount)&&source.pageCount>=1?source.pageCount:1
 const firstPage=Number.isSafeInteger(source.firstPage)&&source.firstPage>=1?source.firstPage:Number.isSafeInteger(source.page)&&source.page>=1?source.page:1
 const lastPage=Number.isSafeInteger(source.lastPage)&&source.lastPage>=firstPage?source.lastPage:firstPage
 if(lastPage>pageCount)throw Error('scope')
 let partial=!!(source.truncated||source.invalid)||firstPage!==1||lastPage<pageCount
 const reports=[],seen=new Set()
 let rowsTotal=0
 for(const r of source.reports){
  if(!['approved','registered'].includes(r?.status))continue
  const w=shop(r.shop)
  if(!w||!workshops.includes(w))throw Error('scope')
  const d=scopeDate(r.date),reportMonth=month(r.month)||d?.slice(0,7)
  if(m!=='all'&&reportMonth!==m){partial=true;continue}
  const id=str(r.id,150),dedup=id?[w,str(r.source,40),id].join('|'):null
  if(dedup&&seen.has(dedup)){partial=true;continue}
  if(dedup)seen.add(dedup)
  if(!Array.isArray(r.rows)||r.rows.length>maxRows||rowsTotal+r.rows.length>maxRows)throw Error('limit')
  const rows=r.rows.map(reportRow).filter(Boolean)
  rowsTotal+=rows.length
  if(rows.length!==r.rows.length)partial=true
  if(rows.length)reports.push({shop:w,date:d,status:r.status,rows})
 }
 if(!reports.length)throw Error('empty')
 return {...base,month:m,firstPage,lastPage,pageCount,partial,reports}
}
function validPlain(x,kind){
 if(!x||x.v!==version||x.kind!==kind||!Array.isArray(x.workshops)||!x.workshops.length||x.workshops.some(w=>!shop(w))||
  !day(x.today)||typeof x.savedAt!=='string'||!Number.isFinite(Date.parse(x.savedAt)))return false
 if(kind==='plan')return !!month(x.month)&&x.workshops.length===1&&Array.isArray(x.targets)&&Array.isArray(x.assignments)&&Array.isArray(x.special)
 if(kind==='reports')return (x.month==='all'||!!month(x.month))&&Array.isArray(x.reports)
 return false
}
async function derive(password,salt){
 if(!passwordOK(password))throw Error('password')
 const root=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
const aad=(kind,rev)=>encoder.encode(viewKey(kind)+':'+rev)
function revision(storage){
 let rev=storage.getItem(REVOCATION_KEY)
 if(!revisionOK(rev)){rev=randomHex();storage.setItem(REVOCATION_KEY,rev)}
 return rev
}
export function readRevocation(storage=localStorage){return revision(storage)}
export async function sealSavedView(snapshot,password,rev){
 if(!validPlain(snapshot,snapshot?.kind)||!revisionOK(rev))throw Error('scope')
 const raw=encoder.encode(JSON.stringify(snapshot))
 if(raw.length>maxBytes)throw Error('limit')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(snapshot.kind,rev)},await derive(password,salt),raw)
 return JSON.stringify({v:version,rev,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(encrypted))})
}
export async function openSavedView(kind,sealed,password,rev){
 if(!validType(kind)||typeof sealed!=='string'||sealed.length>Math.ceil((maxBytes+32)/3)*4+300||!revisionOK(rev))throw Error('locked')
 const x=JSON.parse(sealed)
 if(x.v!==version||x.rev!==rev)throw Error('locked')
 const salt=unb64(x.salt),iv=unb64(x.iv),ciphertext=unb64(x.ciphertext)
 if(salt.length!==16||iv.length!==12||ciphertext.length<16||ciphertext.length>maxBytes+16)throw Error('locked')
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(kind,rev)},await derive(password,salt),ciphertext)
 const data=JSON.parse(decoder.decode(clear))
 if(!validPlain(data,kind))throw Error('locked')
 return data
}
export async function saveSnapshot(snapshot,password,storage=localStorage,expectedRevision=null){
 const rev=revision(storage),k=viewKey(snapshot.kind)
 if(expectedRevision!==null&&rev!==expectedRevision)throw Error('locked')
 const before=storage.getItem(k)
 const sealed=await sealSavedView(snapshot,password,rev)
 // Do not resurrect a saved copy after logout or overwrite a concurrent save.
 if(storage.getItem(REVOCATION_KEY)!==rev||storage.getItem(k)!==before)throw Error('locked')
 storage.setItem(k,sealed)
 if(storage.getItem(REVOCATION_KEY)!==rev){if(storage.getItem(k)===sealed)storage.removeItem(k);throw Error('locked')}
 return true
}
export async function unlockSnapshot(kind,password,storage=localStorage){
 const rev=storage.getItem(REVOCATION_KEY),k=viewKey(kind),sealed=storage.getItem(k)
 const data=await openSavedView(kind,sealed,password,rev)
 if(storage.getItem(REVOCATION_KEY)!==rev||storage.getItem(k)!==sealed)throw Error('locked')
 return data
}
export function clearSavedViews(storage=localStorage){
 // Revoke first, then delete; in-progress encryption cannot revive access.
 storage.removeItem(REVOCATION_KEY)
 try{storage.setItem(REVOCATION_KEY,randomHex())}catch{}
 for(const k of kinds)storage.removeItem(viewKey(k))
}
export function hasSaved(kind,storage=localStorage){
 try{const x=JSON.parse(storage.getItem(viewKey(kind))??'null');return x?.v===version&&revisionOK(x.rev)&&x.rev===storage.getItem(REVOCATION_KEY)}catch{return false}
}
const assets=[[VIEW_HTML,/text\/html/i],[VIEW_MODULE,/(?:javascript|ecmascript)/i],[VIEW_SCRIPT,/(?:javascript|ecmascript)/i]]
function handshake(controller){
 return new Promise(resolve=>{
  if(!controller)return resolve(false)
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(false)},1000)
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.savedView===version)}
  try{controller.postMessage({type:'saba-saved-view-version'},[channel.port2])}catch{clearTimeout(timer);channel.port1.close();resolve(false)}
 })
}
export async function prepareViewer(){
 if(!('serviceWorker' in navigator)||!globalThis.caches)throw Error('storage')
 const sw=navigator.serviceWorker,reg=await sw.register('/meditoos-sw.js',{updateViaCache:'none'})
 await reg.update().catch(()=>{})
 const deadline=Date.now()+10000
 while(!(await handshake(sw.controller))&&Date.now()<deadline)await new Promise(r=>setTimeout(r,200))
 if(!await handshake(sw.controller))throw Error('worker')
 // Only immutable public shell files; never store the current route or a
 // private API response. Store both only after both responses are validated.
 const cache=await caches.open(VIEW_CACHE)
 const replies=await Promise.all(assets.map(async ([path,type])=>{
  const r=await fetch(path,{credentials:'omit',cache:'reload'})
  if(!r.ok||r.redirected||!type.test(r.headers.get('content-type')||''))throw Error('asset')
  return [path,r]
 }))
 for(const [path,r] of replies)await cache.put(path,r)
 return true
}
