import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
export default defineEventHandler(async event=>{
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 await requireSabaPlanningManager(event)
 const q=getQuery(event),shop=q.workshop,month=q.month,date=q.date
 if(!['1','2'].includes(shop)||typeof month!=='string'||solar(month+'/01')!==month+'/01'||month>tehranToday().slice(0,7)||date!==undefined&&(typeof date!=='string'||solar(date)!==date||!date.startsWith(month+'/')))throw createError({statusCode:400,statusMessage:'کارگاه و تاریخ معتبر لازم است'})
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503})
 const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_sepidar_order_evidence_v1'").first();if(!t)return {rows:[],shop,month}
 const found=await db.prepare("SELECT payload FROM saba_sepidar_order_evidence_v1 WHERE workshop=? AND order_date>=? AND order_date<=? ORDER BY order_date,order_id LIMIT 501").bind(shop,date??month+'/01',date??month+'/31').all()
 const rows=[];for(const raw of found.results.slice(0,500)){let r;try{r=JSON.parse(raw.payload)}catch{continue}if(r.productionEffect!==false||r.workshop!==shop||!r.date.startsWith(month+'/')||date&&r.date!==date)continue;rows.push({id:r.id,date:r.date,orderNumber:r.orderNumber,code:r.code,name:r.name,unit:r.unit,quantity:r.quantity,statusRaw:r.statusRaw,center:r.center,period:r.period})}
 return {shop,month,rows,truncated:found.results.length>500,productionEffect:false}
})
