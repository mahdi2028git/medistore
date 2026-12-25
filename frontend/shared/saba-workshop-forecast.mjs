import {monthCalendar,spread,previousMonths} from './saba-order-plan.mjs'
const units=['عدد','ست']
export function proposedWorkshopForecast({month,shop,history=[],receiptHistory=[],closed=[],goods=[]}={}){
 const fail={ready:false,rows:[],days:[],totals:[],excludedFractional:0,sourceMonths:[],reason:'invalid-month'}
 if(!['1','2'].includes(String(shop))||typeof month!=='string'||!/^14\d{2}\/\d{2}$/.test(month))return fail
 // Company confirmed 1 Dey 1405 closed (19 workdays including official holidays).
 const closures=[...new Set([...closed,...(month==='1405/10'?['1405/10/01']:[])])]
 const sourceMonths=previousMonths(month,3),calendar=monthCalendar(month+'/01',closures,month+'/01');if(!calendar.known||!Array.isArray(calendar.all)||!calendar.all.length)return {...fail,sourceMonths,reason:'calendar-unknown'}
 const rows=[],seen=new Set();let excludedFractional=0
 for(const g of goods){
  const code=String(g.code),unit=g.basis;if(!units.includes(unit)||seen.has(code+'|'+unit))continue;seen.add(code+'|'+unit)
  const raw=history.filter(h=>sourceMonths.includes(h.month)&&String(h.code)===code&&h.unit===unit&&Number.isInteger(h.workdays)&&h.workdays>0&&h.workdays<=31&&Number.isFinite(h.quantity)&&h.quantity>=0)
  excludedFractional+=raw.filter(h=>!Number.isSafeInteger(h.quantity)).length
  const byMonth=new Map();for(const h of raw.filter(h=>Number.isSafeInteger(h.quantity)))if(!byMonth.has(h.month))byMonth.set(h.month,h)
  const valid=[...byMonth.values()];if(!valid.length)continue
  const target=Math.floor(valid.reduce((s,h)=>s+h.quantity/h.workdays,0)/valid.length*calendar.all.length)
  const receipt=receiptHistory.filter(h=>sourceMonths.includes(h.month)&&String(h.code)===code&&h.unit===unit&&Number.isSafeInteger(h.quantity)&&h.quantity>=0&&Number.isInteger(h.workdays)&&h.workdays>0)
  const receiptEstimate=receipt.length?Math.floor(receipt.reduce((s,h)=>s+h.quantity/h.workdays,0)/receipt.length*calendar.all.length):null
  const byDay=spread(target,calendar.all)
  rows.push({code,name:g.name,unit,target,months:valid.length,receiptEstimate,byDay,decades:[1,2,3].map(n=>({decade:n,quantity:byDay.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===n).reduce((s,d)=>s+d.qty,0)}))})
 }
 const totals=units.map(unit=>({unit,quantity:rows.filter(r=>r.unit===unit).reduce((s,r)=>s+r.target,0),models:rows.filter(r=>r.unit===unit).length})).filter(t=>t.models)
 return {ready:rows.length>0,reason:rows.length?'':'history-missing',sourceMonths,availableMonths:[...new Set(history.filter(h=>sourceMonths.includes(h.month)&&Number.isSafeInteger(h.quantity)&&h.quantity>=0).map(h=>h.month))],rows:rows.sort((a,b)=>a.name.localeCompare(b.name,'fa')),days:calendar.all,totals,excludedFractional,proposed:true}
}
