import {digits,solar} from './saba-survey.mjs'
const keyPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const text=(v,max,required=false)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)&&(!required||v.trim().length>=2)?v.trim():null
const qty=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000
export function normalizeCustomerOrder(body,today,{allowPast=false}={}){
 if(!body||body.version!==1||typeof body.id!=='string'||!keyPattern.test(body.id)||typeof today!=='string'||solar(today)!==today)return null
 const customer=text(body.customer,120,true),rawPhone=text(body.phone,32,true),note=text(typeof body.note==='string'?body.note.replace(/[\r\n\t]+/g,' '):body.note??'',1000),due=typeof body.deliveryDate==='string'?solar(body.deliveryDate):null
 if(!customer||!rawPhone||note===null||!due||(!allowPast&&due<today)||Number(due.slice(0,4))>Number(today.slice(0,4))+1||!Array.isArray(body.lines)||!body.lines.length||body.lines.length>50)return null
 let phone=digits(rawPhone).replace(/[\s()-]/g,'').replace(/^0098/,'+98').replace(/^0(?=\d{10}$)/,'+98')
 if(!/^\+?[1-9]\d{6,14}$/.test(phone))return null
 const lines=[],seen=new Set()
 for(const x of body.lines){const color=text(x?.color??'',100),size=text(x?.size??'',100),print=text(x?.print??'',180)
  if(!Number.isSafeInteger(x?.productId)||x.productId<1||!qty(x.quantity)||color===null||size===null||print===null)return null
  const identity=JSON.stringify([x.productId,color,size,print]);if(seen.has(identity))return null;seen.add(identity)
  lines.push({productId:x.productId,quantity:x.quantity,color,size,print})
 }
 return {id:body.id,version:1,customer,phone,deliveryDate:due,note,lines}
}
// Exact approved-catalog sales unit crosswalk. A set is one sellable set,
// not the number of components on its packaging label. Missing/ambiguous
// unit for an unlisted product is not silently treated as a count.
const knownSetIds=new Set([2078834,2078884,2078890,2078894,2078895,2078897,2078915,2078923])
const knownCountIds=new Set([2078033,2078046,2078074,2078084,2078097,2078103,2078107,2078110,2078115,2078798,2078814,2078929,2079100,2079172,2079195])
export function customerOrderUnit(p){
 if(!p||p.orderable!==true||!Number.isSafeInteger(p.id)||typeof p.name!=='string'||!p.name)return null
 const unit=typeof p.unit==='string'?p.unit.trim():''
 if(knownSetIds.has(p.id))return (!unit||unit==='عدد'||unit==='ست')?'ست':null
 if(knownCountIds.has(p.id))return (!unit||unit==='عدد')?'عدد':null
 return ['عدد','ست'].includes(unit)?unit:null
}
export function attachCustomerProducts(request,catalog){
 const byId=new Map(catalog.map(p=>({...p,unit:customerOrderUnit(p)})).filter(p=>p.unit).map(p=>[p.id,p]))
 if(request.lines.some(l=>!byId.has(l.productId)))return null
 return {...request,lines:request.lines.map(l=>({...l,name:byId.get(l.productId).name,unit:byId.get(l.productId).unit}))}
}
export async function customerOrderHash(secret,value){
 if(typeof secret!=='string'||secret.length<32)return null
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}
export async function customerOrderBuckets(secret,ip,phone,now){
 if(typeof ip!=='string'||!ip||ip.length>64||typeof phone!=='string'||!Number.isSafeInteger(now))return null
 const hour=Math.floor(now/3600),day=Math.floor(now/86400)
 const data=[['ip',ip,hour,(hour+2)*3600,15],['phone',phone,day,(day+2)*86400,8],['global','all',day,(day+2)*86400,300]]
 const out=[]
 for(const [type,value,bucket,expires,limit] of data){const hash=await customerOrderHash(secret,['customer-order-rate-v1',type,value,bucket].join(':'));if(!hash)return null;out.push({key:hash,expires,limit})}
 return out
}
export function commercialDemandLines(request,verifiedMapping,confirmedDueDate,today,urgent=false){
 // Custom variants require a separate validated product/variant mapping.
 if(typeof confirmedDueDate!=='string'||solar(confirmedDueDate)!==confirmedDueDate||confirmedDueDate<today||typeof urgent!=='boolean'||!request?.lines?.length)return null
 const out=[]
 for(let i=0;i<request.lines.length;i++){
  const l=request.lines[i],m=verifiedMapping.get(l.productId)
  if(l.color||l.size||l.print||!m||!['1','2'].includes(String(m.shop))||!['عدد','ست'].includes(m.basis)||!m.code||!qty(l.quantity)||l.unit!==m.publicUnit||m.publicUnit!==m.basis)return null
  out.push({line:i+1,shop:String(m.shop),code:String(m.code),name:m.name,unit:m.basis,quantity:l.quantity,dueDate:confirmedDueDate,urgent,kind:'customer-order'})
 }
 return out
}

// Automated ATP is not connected in this draft; approval requires an explicit
// manager override with reason and clear unknown status. Never call it a promise.
export function manualCapacityOverride(input){const reason=text(input?.overrideReason,500,true);return input?.manualOverride===true&&reason&&reason.length>=8?{type:'manual-override',capacity:'unknown',freeStock:'unknown',reason}:null}
