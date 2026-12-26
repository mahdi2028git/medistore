import {requireCatalogAdmin} from '../../../utils/catalog-admin'
import {getDB} from '../../../utils/db'
import {writeOwnerDirectoryStaff} from '../../../utils/planning-model.js'
export default defineEventHandler(async event=>{
 // Authenticate the legacy owner and validate same origin before touching body or DB.
 await requireCatalogAdmin(event,true)
 const declared=Number(getRequestHeader(event,'content-length')||0)
 if(declared>4096)throw createError({statusCode:413,message:'حجم درخواست بیش از حد مجاز است.'})
 const raw=await readRawBody(event,false)
 if(!raw?.byteLength||raw.byteLength>4096)throw createError({statusCode:400,message:'حجم درخواست معتبر نیست.'})
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{throw createError({statusCode:400,message:'درخواست معتبر نیست.'})}
 return writeOwnerDirectoryStaff({admin:true,status:'admin',db:getDB(event)},body)
})
