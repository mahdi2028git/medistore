// Group submitted records for display only. Each immutable report remains individually reviewable.
export function groupWorkshopReports(reports=[]){
 const groups=new Map()
 for(const report of reports){if(!report||!['1','2'].includes(String(report.shop))||typeof report.date!=='string')continue
  const key=report.date+'|'+report.shop
  if(!groups.has(key))groups.set(key,{key,date:report.date,shop:String(report.shop),reports:[],approved:0,pending:0,rejected:0,registered:0,unknown:0})
  const g=groups.get(key);g.reports.push(report)
  const status=['approved','pending','rejected','registered'].includes(report.status)?report.status:'unknown';g[status]++
 }
 return [...groups.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.shop.localeCompare(b.shop))
}
