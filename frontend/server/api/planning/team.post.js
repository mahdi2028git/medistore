import {identity,writePlanning} from '../../utils/planning-team.js'
export default defineEventHandler(async event=>{
 const actor=await identity(event,true)
 const declared=Number(getRequestHeader(event,'content-length')||0)
 if(declared>48000)throw createError({statusCode:413,message:'حجم درخواست بیش از حد مجاز است.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>48000)throw createError({statusCode:400,message:'حجم درخواست معتبر نیست.'})
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 return writePlanning(actor,body)
})
