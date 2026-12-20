import {digits,solar,tehranToday} from './saba-survey.mjs'
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const number=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max
const optional=(x,max)=>x===null||number(x,max)
export function parseDaily(body,today=tehranToday()){
 if(!exact(body,['id','date','shop','shift','people','machines','power','other','setup','rows']))return null
 if(typeof body.id!=='string'||!/^([0-9a-f]{8})-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(body.id))return null
 if(typeof body.date!=='string'||body.date.length>10||!solar(body.date)||solar(body.date)>today)return null
 if(![1,2].includes(body.shop)||!['صبح','عصر','شب','کل روز'].includes(body.shift))return null
 if(!optional(body.people,1000)||!optional(body.machines,1000))return null
 const times=[body.power,body.other,body.setup]
 if(!times.every(n=>optional(n,1440))||times.reduce((n,x)=>n+(x??0),0)>1440)return null
 if(!Array.isArray(body.rows)||!body.rows.length||body.rows.length>12)return null
 const seen=new Set(),rows=[]
 for(const row of body.rows){
  if(!exact(row,['code','unit','good','waste','rework','packs','size']))return null
  if(typeof row.code!=='string'||!/^\d{1,18}$/.test(digits(row.code))||seen.has(digits(row.code)))return null
  seen.add(digits(row.code))
  if(!['عدد','ست','رول'].includes(row.unit)||!number(row.good,1000000)||!optional(row.waste,1000000)||!optional(row.rework,1000000))return null
  if(!optional(row.packs,1000000)||!optional(row.size,1000000)||row.size===0||(row.packs!==null&&!row.size))return null
  rows.push({...row,code:digits(row.code)})
 }
 return {...body,date:solar(body.date),rows}
}
export const schema="CREATE TABLE IF NOT EXISTS saba_daily_inbox (request_id TEXT PRIMARY KEY, received INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', payload TEXT NOT NULL)"
export const indexSql="CREATE INDEX IF NOT EXISTS saba_daily_received ON saba_daily_inbox(received)"
// A single conditional write serializes quota checks across simultaneous requests.
export const insertSql=`INSERT INTO saba_daily_inbox(request_id,received,payload)
 SELECT ?,?,?
 WHERE (SELECT count(*) FROM saba_daily_inbox WHERE received>?-60)<12
 AND (SELECT count(*) FROM saba_daily_inbox WHERE received>?-86400)<300
 ON CONFLICT(request_id) DO NOTHING`
