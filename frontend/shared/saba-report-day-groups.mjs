// Group submitted reports for display only. Paper evidence stays distinct from
// native approvals; month-only dates never masquerade as an exact first day.
export function groupWorkshopReports(reports=[]){
 const groups=new Map()
 for(const report of reports){
  if(!report)continue
  const paper=report.source==='paper',shop=['1','2'].includes(String(report.shop))?String(report.shop):null
  if(!paper&&(!shop||typeof report.date!=='string'))continue
  const precision=paper?report.precision:'day'
  if(!['day','month','unknown'].includes(precision))continue
  const date=precision==='unknown'?null:precision==='month'?report.date?.slice(0,7):report.date
  if(precision!=='unknown'&&typeof date!=='string')continue
  const key=(date??'unknown')+'|'+(shop??'unknown')+'|'+precision
  if(!groups.has(key))groups.set(key,{key,date,precision,shop,reports:[],approved:0,pending:0,rejected:0,registered:0,unknown:0,paper:0,paperPending:0})
  const g=groups.get(key);g.reports.push(report)
  if(paper){g.paper++;if(report.status==='checked'||report.dailyConfirmed||report.sepidarStatus==='registered')g.registered++;else if(report.status==='pending')g.paperPending++;continue}
  const status=['approved','pending','rejected','registered'].includes(report.status)?report.status:'unknown';g[status]++
 }
 return [...groups.values()].sort((a,b)=>(b.date??'').localeCompare(a.date??'')||(a.shop??'').localeCompare(b.shop??''))
}
