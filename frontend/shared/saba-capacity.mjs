export const stages = ['برش','زیگزاگ','دوخت','نواردوزی','کش‌دوزی','چاپ','رول‌کردن','دکمه‌زنی','اتو','کنترل کیفیت','بسته‌بندی']
export const monthOK = x => typeof x === 'string' && /^14\d{2}-(0[1-9]|1[0-2])$/.test(x)
export const workshopOK = x => x === '1' || x === '2'
const int = (x, min, max) => Number.isInteger(x) && x >= min && x <= max
const norm = x => x.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').trim().replace(/\s+/g,' ')
export function normalizeCapacity(x) {
 if (!x || !workshopOK(x.workshop) || !monthOK(x.month) || typeof x.product !== 'string' || typeof x.confirmed !== 'boolean') return null
 const product = norm(x.product)
 if (!product || product.length > 100 || !Array.isArray(x.steps) || x.steps.length < 1 || x.steps.length > stages.length) return null
 const seen = new Set(), steps = []
 for (const s of x.steps) {
  if (!s || !stages.includes(s.name) || seen.has(s.name) || (s.plan !== null && !int(s.plan,0,50000000)) || !Array.isArray(s.logs) || s.logs.length > 62) return null
  seen.add(s.name)
  const logs = [], dates = new Set()
  for (const l of s.logs) {
   if (!l || !int(l.day,1,+(x.month.slice(-2)) > 6 ? 30 : 31) || !int(l.shift,1,2) || dates.has(l.day+':'+l.shift) || !int(l.minutes,1,500000) || !int(l.stop,0,l.minutes-1) || !int(l.good,0,1000000) || !int(l.waste,0,1000000)) return null
   dates.add(l.day+':'+l.shift)
   logs.push({day:l.day,shift:l.shift,minutes:l.minutes,stop:l.stop,good:l.good,waste:l.waste})
  }
  steps.push({name:s.name,plan:s.plan,logs})
 }
 return {workshop:x.workshop,month:x.month,product,confirmed:x.confirmed,steps}
}
export function capacityReport(row) {
 let downstreamYield = 1
 const report = row.steps.map(s=>{
  const totals=s.logs.reduce((a,l)=>({net:a.net+l.minutes-l.stop,good:a.good+l.good,waste:a.waste+l.waste}),{net:0,good:0,waste:0})
  const rate=totals.net ? totals.good/totals.net : null
  const tested=totals.good+totals.waste
  const yieldRate=tested ? totals.good/tested : null
  const dayRate=rate===null ? null : rate*480
  const limit=s.plan===0?0:rate===null||s.plan===null||!tested?null:rate*s.plan
  return {name:s.name,minutes:totals.net,good:totals.good,waste:totals.waste,dayRate,limit,yieldRate,count:s.logs.length}
 })
 for (let i=report.length-1;i>=0;i--){
  const s=report[i]
  s.finalLimit=s.limit===null||downstreamYield===null?null:Math.floor(s.limit*downstreamYield+1e-10)
  downstreamYield=downstreamYield===null||s.yieldRate===null?null:downstreamYield*s.yieldRate
 }
 const complete=row.confirmed && report.length && report.every(s=>s.finalLimit!==null)
 const tight=complete ? report.reduce((a,b)=>a.finalLimit<=b.finalLimit?a:b) : null
 return {stages:report,capacity:tight?.finalLimit??null,bottleneck:tight?.name??null}
}
