import {solar} from './saba-survey.mjs'
const clean=v=>typeof v==='string'?v.trim():''
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000
const meter=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000000&&Math.abs(v*1000-Math.round(v*1000))<0.00001
const sku=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(v)
export function cutAccess(actor,role,affiliation){
 const active=!actor?.admin&&actor?.status==='active'&&Number.isSafeInteger(actor.user?.id)
 const member=active&&affiliation==='workshop1',manager=active&&role==='planning_manager'
 return {read:!!(member||manager),write:!!(member||manager),team:!!(manager||(member&&role==='workshop_lead'))}
}
export function validateCutRow(raw,dateLimit){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.station!=='11'||raw.workshop!=='1')return null
 const date=solar(raw.date),productCode=clean(raw.productCode),materialCode=clean(raw.materialCode)
 if(!date||date>dateLimit||!sku(productCode)||materialCode&&!sku(materialCode)||!count(raw.cutCount)||!count(raw.cutLengths)||!count(raw.rollCount)||!meter(raw.consumedMeters)||!meter(raw.wasteMeters))return null
 const variable=raw.variableRollMeters
 if(!Array.isArray(variable)||variable.length>1000||variable.some(v=>!meter(v)))return null
 const rollMeters=raw.rollMeters
 if(rollMeters!==null&&!meter(rollMeters)||variable.length&&rollMeters!==null||!variable.length&&raw.rollCount>0&&rollMeters===null)return null
 const id=clean(raw.id)
 if(!/^[a-f0-9-]{36}$/i.test(id))return null
 return {id,workshop:'1',station:'11',date,productCode,materialCode:materialCode||null,cutCount:raw.cutCount,consumedMeters:raw.consumedMeters,wasteMeters:raw.wasteMeters,cutLengths:raw.cutLengths,rollCount:raw.rollCount,rollMeters,variableRollMeters:variable,confirmedByLead:false}
}
export function cutCheck(r){
 const variable=Array.isArray(r.variableRollMeters)&&r.variableRollMeters.length>0
 const rollTotal=variable?r.variableRollMeters.reduce((a,b)=>a+b,0):r.rollMeters===null?0:r.rollCount*r.rollMeters
 const flags=[]
 if(variable&&r.variableRollMeters.length!==r.rollCount)flags.push('تعداد طاقه با طول‌های جداگانه همخوان نیست.')
 if(r.rollCount===0&&(rollTotal>0||r.rollMeters>0))flags.push('طول طاقه بدون تعداد طاقه ثبت شده است.')
 if(r.wasteMeters>r.consumedMeters)flags.push('ضایعات از مقدار مصرف واقعی بیشتر است؛ بررسی شود.')
 if(Math.abs(r.consumedMeters-rollTotal)>0.001)flags.push('طول طاقه‌ها با مصرف واقعی برابر نیست؛ مقدار باقیمانده یا ورودی را بررسی کنید.')
 return {rollTotal:Math.round(rollTotal*1000)/1000,flags}
}
