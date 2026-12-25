import {requireInternalProduction} from '../utils/saba-internal-access.js'
import {parseDaily,schema,indexSql,insertSql} from '../../shared/saba-public-daily.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const fail=statusCode=>{throw createError({statusCode})}
 if(getMethod(event)!=='POST')return fail(405)
 const url=getRequestURL(event)
 if(url.search||getRequestHeader(event,'origin')!==url.origin)return fail(403)
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))return fail(415)
 const size=Number(getRequestHeader(event,'content-length'))
 if(!Number.isSafeInteger(size)||size<2||size>8192)return fail(413)
 const raw=await readRawBody(event,false)
 if(!raw||raw.length!==size)return fail(400)
 let body
 try{body=parseDaily(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)))}catch{return fail(400)}
 if(!body)return fail(400)
 const scope=await requireInternalProduction(event)
 if(!scope.allowed.includes(String(body.shop)))return fail(403)
 const db=event.context.cloudflare?.env?.DB
 if(!db)return fail(503)
 const {id,...report}=body
 let result
 try{
  await db.prepare(schema).run()
  await db.prepare(indexSql).run()
  const now=Math.floor(Date.now()/1000)
  result=await db.prepare(insertSql).bind(id,now,JSON.stringify(report),now,now).run()
 }catch{return fail(503)}
 if(result?.meta?.changes!==1)return fail(429)
 setResponseStatus(event,202)
 return {status:'pending'}
})
