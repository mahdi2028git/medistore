import {parallelTiming} from './saba-hourly-capacity.mjs'
// A product-specific ideal pipeline is not a shared workshop allocation.
// Do not sum independently configured product maxima, even for equal units.
export function workshopNominalCapacity(shop,normalMinutes,scenarios=[]){
 const minutes=Number.isSafeInteger(normalMinutes)&&normalMinutes>0&&normalMinutes<=1440?normalMinutes:null
 const valid=[]
 for(const s of scenarios??[]){
  if(!s||!/^\d{7}$/.test(String(s.code))||!['ست','عدد'].includes(s.unit))continue
  const timing=parallelTiming({quantity:1,readyCut:s.readyCut,efficiency:s.efficiency,stages:s.stages})
  if(!timing)continue
  valid.push({code:String(s.code),name:s.name,unit:s.unit,readyCut:s.readyCut,perHour:timing.nominalPerHour,perDay:minutes===null?null:Math.floor(timing.nominalPerHour*minutes/60),updatedAt:s.updatedAt??null})
 }
 // Manager's stated standard: one elastic pass, one resource, 25 seconds.
 // This is a station ceiling only; upstream/downstream allocation is unknown.
 const example=shop==='1'&&minutes!==null&&!valid.some(x=>x.code==='4010001')?{code:'4010001',unit:'ست',seconds:25,resources:1,passes:1,perHour:144,perDay:Math.floor(minutes*60/25)}:null
 return {minutes,workshopQuantity:null,allocationKnown:false,scenarios:valid,conditionalExample:example}
}
