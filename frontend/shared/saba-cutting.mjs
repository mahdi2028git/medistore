import {solar,digits} from './saba-survey.mjs'
const clean=v=>typeof v==='string'?v.trim():''
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000
const meter=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000000&&Math.abs(v*1000-Math.round(v*1000))<0.00001
const sku=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(v)
export const stations=[
 {code:'11',workshop:'1',name:'انبار برش‌کار البسه یک‌بار مصرف',cut:true,packing:false},
 {code:'13',workshop:'1',name:'انبار دوخت و بسته‌بندی البسه یک‌بار مصرف',cut:false,packing:true},
 {code:'31',workshop:'2',name:'انبار برش و گلدوزی البسه پارچه‌ای',cut:true,packing:false},
 {code:'32',workshop:'2',name:'انبار دوخت و دکمه البسه پارچه‌ای',cut:false,packing:false},
 {code:'33',workshop:'2',name:'انبار اتو و بسته‌بندی البسه پارچه‌ای',cut:false,packing:true}
]
export const units=['عدد','ست','قطعه','بسته','متر','جفت']
const stationBy=code=>stations.find(x=>x.code===code)
export function stationAccess(actor,role,affiliation){
 const active=!actor?.admin&&actor?.status==='active'&&Number.isSafeInteger(actor.user?.id)
 const manager=active&&role==='planning_manager',workshop=affiliation==='workshop1'?'1':affiliation==='workshop2'?'2':null
 const allowed=active?(manager?['1','2']:workshop?[workshop]:[]):[]
 return {allowed,team:!!(manager||(active&&workshop&&role==='workshop_lead')),approve:!!(manager||(active&&workshop&&role==='workshop_lead'))}
}
// Compatibility helper for prior cutting unit suite.
export function cutAccess(actor,role,affiliation){
 const a=stationAccess(actor,role,affiliation),read=a.allowed.includes('1')
 return {read,write:read,team:read&&a.team}
}
export function validateStationRow(raw,dateLimit,access){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const station=stationBy(raw.station);if(!station||station.workshop!==raw.workshop||!access?.allowed.includes(station.workshop))return null
 const date=solar(raw.date),productCode=clean(raw.productCode),materialCode=clean(raw.materialCode)
 const reportReference=digits(clean(raw.reportReference)).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').toLowerCase()
 const mode=raw.recordType,unit=clean(raw.unit),id=clean(raw.id)
 if(!date||date>dateLimit||!sku(productCode)||materialCode&&!sku(materialCode)||!units.includes(unit)||!/^[a-f0-9-]{36}$/i.test(id)||!/^[-\p{L}\p{N}._/]{1,64}$/u.test(reportReference))return null
 const common={id,workshop:station.workshop,station:station.code,date,productCode,unit,reportReference,source:'website',recordType:mode}
 if(mode==='packing-approval'){
  if(!station.packing||!access.approve||!count(raw.approvedCount)||!raw.approvedCount||raw.deliveredCount!==null)return null
  return {...common,materialCode:null,deliveredCount:null,approvedCount:raw.approvedCount,consumedMeters:null,wasteMeters:null,cutLengths:null,rollCount:null,rollMeters:null,variableRollMeters:[],confirmedByLead:true}
 }
 if(mode!=='handoff'||!count(raw.deliveredCount)||raw.approvedCount!==null)return null
 const numeric=(v,fn)=>v===null||fn(v)
 if(!numeric(raw.cutLengths,count)||!numeric(raw.rollCount,count)||!numeric(raw.consumedMeters,meter)||!numeric(raw.wasteMeters,meter)||!numeric(raw.rollMeters,meter))return null
 if(station.cut&&[raw.cutLengths,raw.rollCount,raw.consumedMeters,raw.wasteMeters].includes(null))return null
 const variable=raw.variableRollMeters
 if(!Array.isArray(variable)||variable.length>1000||variable.some(v=>!meter(v))||variable.length&&raw.rollMeters!==null||!variable.length&&raw.rollCount>0&&raw.rollMeters===null)return null
 return {...common,materialCode:materialCode||null,deliveredCount:raw.deliveredCount,approvedCount:null,consumedMeters:raw.consumedMeters,wasteMeters:raw.wasteMeters,cutLengths:raw.cutLengths,rollCount:raw.rollCount,rollMeters:raw.rollMeters,variableRollMeters:variable,confirmedByLead:false}
}
export function validateCutRow(raw,dateLimit){
 if(!raw||raw.station!=='11'||raw.workshop!=='1')return null
 const v=validateStationRow({...raw,reportReference:raw.id,recordType:'handoff',unit:'قطعه',deliveredCount:raw.cutCount,approvedCount:null},dateLimit,{allowed:['1'],approve:false})
 return v&&{...v,cutCount:v.deliveredCount}
}
export function cutCheck(r){
 if(r.recordType==='packing-approval')return {rollTotal:null,flags:[]}
 const variable=Array.isArray(r.variableRollMeters)&&r.variableRollMeters.length>0
 const rollTotal=variable?r.variableRollMeters.reduce((a,b)=>a+b,0):r.rollMeters!==null&&r.rollCount!==null?r.rollCount*r.rollMeters:r.rollCount===0?0:null
 const flags=[]
 if(variable&&r.variableRollMeters.length!==r.rollCount)flags.push('تعداد طاقه با طول‌های جداگانه همخوان نیست.')
 if((r.rollCount===null||r.rollCount===0)&&(rollTotal>0||r.rollMeters>0))flags.push('طول طاقه بدون تعداد طاقه ثبت شده است.')
 if(r.wasteMeters!==null&&r.consumedMeters!==null&&r.wasteMeters>r.consumedMeters)flags.push('ضایعات از مقدار مصرف واقعی بیشتر است؛ بررسی شود.')
 if(rollTotal!==null&&r.consumedMeters!==null&&Math.abs(r.consumedMeters-rollTotal)>0.001)flags.push('طول طاقه‌ها با مصرف واقعی برابر نیست؛ مقدار باقیمانده یا ورودی را بررسی کنید.')
 return {rollTotal:rollTotal===null?null:Math.round(rollTotal*1000)/1000,flags}
}
export function normalizeStored(row){
 if(row.recordType)return row
 return {...row,recordType:'handoff',unit:'برش',source:'website',reportReference:null,deliveredCount:row.cutCount,approvedCount:null}
}
