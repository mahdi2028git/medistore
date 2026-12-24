import {solar} from './saba-survey.mjs'
import {monthDays} from './saba-period.mjs'
export function previousCapacityMonths(month){
 const parts=String(month).match(/^(\d{4})\/(0[1-9]|1[0-2])$/)
 if(!parts)return []
 let year=Number(parts[1]),m=Number(parts[2]),out=[]
 for(let i=0;i<3;i++){m--;if(m===0){year--;m=12}out.unshift(year+'/'+String(m).padStart(2,'0'))}
 return out
}
export function capacityBusinessStage(workshop,center,final,unit){
 center=String(center)
 if(['1002','1007','1010'].includes(center)&&final===0)return ['عدد','قطعه','برش'].includes(unit)?'cut':null
 if(String(workshop)==='1'&&center==='1005'&&unit==='عدد')return 'intermediate'
 if(center==='1011'&&final===0)return 'intermediate'
 if(final===1&&unit==='ست')return 'set'
 if(final===1&&unit==='عدد')return 'finished'
 return null
}
export function observedCapacityAt(range,date,today){
 if(!range||typeof date!=='string'||typeof today!=='string'||solar(date)!==date||solar(today)!==today)return null
 const day=Number(date.slice(-2)),priorMonth=previousCapacityMonths(date.slice(0,7)).at(-1)
 const before=day>1?date.slice(0,7)+'/'+String(day-1).padStart(2,'0'):priorMonth+'/'+String(monthDays(priorMonth.replace('/','-'))).padStart(2,'0')
 const end=before<today?before:today
 const known=(range.days??[]).filter(d=>d.date<=end&&typeof d.quantity==='number'&&Number.isFinite(d.quantity)&&d.quantity>=0)
 const start=known.map(d=>d.date).sort()[0]??null
 const quantities=known.map(d=>d.quantity)
 return {start,end,observations:known.length,observedMonths:[...new Set(known.map(d=>d.date.slice(0,7)))],minimum:quantities.length>=2?Math.min(...quantities):null,maximum:quantities.length>=2?Math.max(...quantities):null}
}

export function aggregateObservedCapacity(ranges,stage,date,today){
 const groups=new Map()
 for(const row of ranges??[]){
  if(row.stage!==stage||!row.unit)continue
  if(!groups.has(row.unit))groups.set(row.unit,new Map())
  const days=groups.get(row.unit)
  for(const d of row.days??[])if(typeof d.quantity==='number'&&Number.isFinite(d.quantity)&&d.quantity>=0)days.set(d.date,(days.get(d.date)||0)+d.quantity)
 }
 return [...groups].map(([unit,days])=>({unit,...observedCapacityAt({days:[...days].map(([date,quantity])=>({date,quantity}))},date,today)})).filter(r=>r.observations>0)
}
