import {solar} from './saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from './saba-period.mjs'
export const orderVersion=1
const max=1000000,validDate=d=>typeof d==='string'&&solar(d)===d
export function orderWorking(date,shop,today,closed=[]){return ['1','2'].includes(shop)&&validDate(date)&&validDate(today)&&date>=today&&officialCalendarKnown(date.slice(0,7).replace('/','-'))&&!isSabaPlanningClosedDay(date.slice(0,7).replace('/','-'),Number(date.slice(-2)))&&!closed.includes(date)}
export async function orderCapabilityWorkshop(shop,token,env){
 if(!['1','2'].includes(shop)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null
 const expected=env?.['SABA_ORDER_KEY_'+shop+'_HASH'];if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))return null
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));let diff=0
 for(let i=0;i<32;i++)diff|=bytes[i]^parseInt(expected.slice(i*2,i*2+2),16)
 return diff===0?shop:null
}
export function orderCatalog(catalog,shop){
 return (catalog??[]).filter(g=>String(g.shop)===shop&&['عدد','ست'].includes(g.basis)).map(g=>({code:String(g.code),name:g.name,unit:g.basis})).filter(g=>g.code&&typeof g.name==='string'&&g.name)
}
export function parseWorkshopOrder(body,{shop,today,closed,catalog}){
 if(!body||body.version!==orderVersion||body.shop!==shop||!orderWorking(body.date,shop,today,closed)||typeof body.id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(body.id)||!Array.isArray(body.lines)||!body.lines.length||body.lines.length>100)return null
 const due=body.dueDate==null||body.dueDate===''?null:body.dueDate
 if(due!==null&&(!validDate(due)||due<body.date))return null
 const seen=new Set(),lines=[]
 for(const raw of body.lines){const g=catalog.find(g=>g.code===raw?.code)
  if(!g||seen.has(g.code)||!Number.isSafeInteger(raw.quantity)||raw.quantity<1||raw.quantity>max)return null
  seen.add(g.code);lines.push({code:g.code,name:g.name,unit:g.unit,quantity:raw.quantity})
 }
 return {id:body.id,version:orderVersion,shop,date:body.date,dueDate:due,lines}
}
