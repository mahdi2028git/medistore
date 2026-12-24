import {authSync,parseGoogleSync,persistGoogleSync} from '../../shared/saba-google-sync.mjs'
import {solar,tehranToday} from '../../shared/saba-survey.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const fail=statusCode=>{throw createError({statusCode})}
 if(getMethod(event)!=='POST')return fail(405)
 if(getRequestURL(event).search||getRequestHeader(event,'origin'))return fail(403)
 const env=event.context.cloudflare?.env
 if(!env?.DB||!env.SABA_GOOGLE_SYNC_TOKEN)return fail(503)
 if(!await authSync(env.SABA_GOOGLE_SYNC_TOKEN,getRequestHeader(event,'authorization')))return fail(403)
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))return fail(415)
 const size=Number(getRequestHeader(event,'content-length'))
 if(!Number.isSafeInteger(size)||size<2||size>4096)return fail(413)
 const raw=await readRawBody(event,false)
 if(!raw||raw.length!==size)return fail(400)
 let parsed
 try{parsed=await parseGoogleSync(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)))}catch{return fail(400)}
 if(!parsed||!solar(parsed.record.date)||solar(parsed.record.date)>tehranToday())return fail(400)
 let result;try{result=await persistGoogleSync(env.DB,parsed,Math.floor(Date.now()/1000))}catch{return fail(503)}
 if(result.status==='conflict')return fail(409)
 setResponseStatus(event,result.status==='accepted'?201:200);return result
})
