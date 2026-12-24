// Read-only public aggregate proposed workload. Rates were derived from the
// minimum observed monthly order quantity / covered official working days,
// Mehr–Azar 1405 through day 29. No customer, product, inventory or order IDs.
export const publicProposedOrderBaseline=Object.freeze({
 asOf:'1405/09/29',month:'1405/10',rates:[
 {workshop:'1',stage:'cut',unit:'عدد',daily:4901,months:3},
 {workshop:'1',stage:'intermediate',unit:'عدد',daily:1556,months:3},
 {workshop:'1',stage:'set',unit:'ست',daily:595,months:3},
 {workshop:'2',stage:'cut',unit:'عدد',daily:198,months:2},
 {workshop:'2',stage:'intermediate',unit:'عدد',daily:38,months:2},
 {workshop:'2',stage:'finished',unit:'عدد',daily:89,months:2}
 ]})
export function publicProposedMetrics(month,workshop,stage,from,to,asOf,workingDays,actualMetrics=[]){
 if(month!==publicProposedOrderBaseline.month||!Array.isArray(workingDays)||from>to)return actualMetrics
 const days=[...new Set(workingDays.filter(d=>typeof d==='string'&&d.slice(0,7)===month&&d>=from&&d<=to))]
 if(!days.length)return actualMetrics
 const elapsed=asOf?days.filter(d=>d<=asOf):[]
 const missing=()=>({total:null,known:0,complete:false})
 const rows=new Map(actualMetrics.map(r=>[r.unit,r]))
 for(const row of publicProposedOrderBaseline.rates.filter(r=>r.workshop===String(workshop)&&r.stage===stage&&r.months>=2)){
  const prev=rows.get(row.unit)
  rows.set(row.unit,{unit:row.unit,target:{total:Math.floor(row.daily*days.length),known:days.length,complete:true},targetElapsed:{total:Math.floor(row.daily*elapsed.length),known:elapsed.length,complete:true},actual:prev?.actual??missing(),provisional:true,complete:false,variance:null,remaining:null})
 }
 return [...rows.values()]
}
