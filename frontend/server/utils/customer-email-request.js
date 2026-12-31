// One identical HTTP boundary for start/finish. Preserve the existing status codes,
// payload cap, origin validation, no-store header and raw JSON parsing order.
import {defineEventHandler,setHeader,getHeader,createError,readRawBody} from 'h3'
export function customerEmailRequest(action){
 return defineEventHandler(async event=>{
  setHeader(event,'Cache-Control','private, no-store')
  if(getHeader(event,'origin')!=='https://meditoos.ir'||!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type')||''))throw createError({statusCode:403,message:'مبدأ درخواست معتبر نیست.'})
  if(Number(getHeader(event,'content-length')||0)>2048)throw createError({statusCode:413,message:'حجم درخواست معتبر نیست.'})
  const raw=await readRawBody(event,false)
  if(!raw?.byteLength||raw.byteLength>2048)throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
  let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
  return action(event,body)
 })
}
