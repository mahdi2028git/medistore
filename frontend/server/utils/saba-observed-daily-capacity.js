import {solar,tehranToday} from '../../shared/saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from '../../shared/saba-period.mjs'

import {capacityBusinessStage} from '../../shared/saba-observed-daily-capacity.mjs'
export function observedDailyCapacity(rows,months,workshop,{includeClosedDays=false,classifyStage=capacityBusinessStage}={}){
 const groups=new Map(),seen=new Set(),allowed=new Set(months)
 let invalid=false
 for(const r of rows){
  const date=r.receipt_date,m=typeof date==='string'?date.slice(0,7):'',month=m.replace('/','-'),day=Number(String(date).slice(-2))
  if(String(r.workshop)!==workshop||!allowed.has(m)||solar(date)!==date||solar(r.source_as_of)!==r.source_as_of||date>r.source_as_of||typeof r.event_id!=='string'||seen.has(r.event_id)||typeof r.receipt_quantity!=='number'||!Number.isFinite(r.receipt_quantity)||r.receipt_quantity<0){invalid=true;continue}
  seen.add(r.event_id)
  if(!includeClosedDays&&(!officialCalendarKnown(month)||isSabaPlanningClosedDay(month,day)))continue
  const code=String(r.product_code??''),center=String(r.center_code??''),final=r.final_equivalent===1?1:0,unit=final===1?r.display_unit:r.source_unit
  if(!/^\d{1,32}$/.test(code)||!/^\d{1,8}$/.test(center)||!['عدد','ست','قطعه','برش','متر'].includes(unit)){invalid=true;continue}
  const stage=classifyStage(workshop,center,final,unit);if(!stage)continue
  const key=[code,stage,unit].join('|')
  if(!groups.has(key))groups.set(key,{code,stage,unit,days:new Map()})
  const g=groups.get(key);g.days.set(date,(g.days.get(date)||0)+r.receipt_quantity)
 }
 const ranges=[]
 for(const {days,...g} of groups.values()){
  ranges.push({...g,days:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,quantity])=>({date,quantity}))})
 }
 return {months,ranges,invalid,truncated:false}
}
export async function historicalCapacityRanges(db,names,month,workshop){
 if(!names.has('saba_sepidar_daily_receipts'))return {months:[],ranges:[],invalid:false,truncated:false}
 const {results}=await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date<=? AND receipt_date<=? ORDER BY receipt_date,event_id LIMIT 5001").bind(workshop,tehranToday(),month+'/31').all()
 const months=[...new Set(results.map(r=>String(r.receipt_date).slice(0,7)))].sort()
 if(results.length>5000)return {months,ranges:[],invalid:false,truncated:true}
 return observedDailyCapacity(results,months,workshop)
}
