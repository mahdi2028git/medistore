import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
const validSecret=s=>typeof s==='string'&&/^[a-f0-9]{64}$/i.test(s)
const sign=(secret,value)=>createHmac('sha256',Buffer.from(secret,'hex')).update(value).digest('hex')
export function issuePublicReportToken(secret,shop,date,now=Math.floor(Date.now()/1000)){
 if(!validSecret(secret)||!['1','2'].includes(shop))return null
 const payload=[shop,date,now,randomUUID()].join('|')
 return payload+'|'+sign(secret,payload)
}
export function verifyPublicReportToken(secret,token,shop,date,now=Math.floor(Date.now()/1000)){
 if(!validSecret(secret)||typeof token!=='string'||token.length>160)return false
 const a=token.split('|');if(a.length!==5||a[0]!==shop||a[1]!==date||!/^\d{10}$/.test(a[2])||!/^[a-f0-9-]{36}$/.test(a[3])||!/^[a-f0-9]{64}$/.test(a[4]))return false
 const age=now-Number(a[2]);if(age<2||age>7200)return false
 return timingSafeEqual(Buffer.from(a[4],'hex'),Buffer.from(sign(secret,a.slice(0,4).join('|')),'hex'))
}
export async function publicReportRate(db,secret,scope,ip,now,max,seconds=3600){
 if(!validSecret(secret))return false
 const bucket=sign(secret,JSON.stringify(['public-report-v1',scope,ip||'unknown',Math.floor(now/seconds)]))
 const expires=(Math.floor(now/seconds)+1)*seconds
 return !!await db.prepare("INSERT INTO sms_rate (bucket,expires_at,hits) VALUES (?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits").bind(bucket,expires,max).first()
}
