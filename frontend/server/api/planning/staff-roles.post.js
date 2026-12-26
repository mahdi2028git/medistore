import {identity} from '../../utils/planning-team.js'
import {listScopedProductionStaff,writeScopedProductionStaff} from '../../utils/planning-model.js'
export default defineEventHandler(async event=>{
 const actor=await identity(event,true,{ensureSchema:false})
 const length=Number(getRequestHeader(event,'content-length')||0)
 if(length>4096)throw createError({statusCode:413,message:'حجم درخواست معتبر نیست.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>4096)throw createError({statusCode:400,message:'درخواست معتبر نیست.'})
 let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 if(body?.action==='list')return listScopedProductionStaff(actor,body)
 return writeScopedProductionStaff(actor,body)
})