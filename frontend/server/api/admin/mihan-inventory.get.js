import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {mihanReport} from '../../inventory/read.mjs'

export default defineEventHandler(async event=>{
 await requireCatalogAdmin(event)
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 if(getRequestURL(event).search)throw createError({statusCode:400})
 const manager=event.context.cloudflare?.env?.IMED_MANAGER
 const token=getCookie(event,'imed_session')
 if(!token||!/^[-_a-zA-Z0-9]{20,256}$/.test(token))throw createError({statusCode:403})
 if(!manager)throw createError({statusCode:503})
 const response=await manager.fetch(new Request('https://meditoos.ir/api/mihan-graph',{
  headers:{cookie:'imed_session='+token,accept:'application/json'},redirect:'manual'
 }))
 if(!response.ok)throw createError({statusCode:[401,403].includes(response.status)?403:503})
 const report=mihanReport(await response.json().catch(()=>null))
 if(!report)throw createError({statusCode:503})
 return report
})
