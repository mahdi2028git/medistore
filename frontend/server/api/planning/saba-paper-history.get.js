import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {paperHistoryProjection} from '../../../shared/saba-paper-history.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),today=tehranToday()
 if(q.month!==undefined&&(typeof q.month!=='string'||solar(q.month+'/01')!==q.month+'/01'||q.month>today.slice(0,7)))throw createError({statusCode:400,statusMessage:'ماه معتبر نیست'})
 if(q.workshop!==undefined&&!scope.allowed.includes(q.workshop))throw createError({statusCode:403,statusMessage:'دسترسی این کارگاه مجاز نیست'})
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503})
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_paper_report_inbox_v1','saba_paper_date_interpretations_v1')").all()).results.map(r=>r.name))
 if(!names.has('saba_paper_report_inbox_v1'))return {reports:[],invalid:false,truncated:false}
 const hasBucket=names.has('saba_paper_date_interpretations_v1'),payload="COALESCE(i.checked_payload,i.original_payload)",shop="json_extract("+payload+",'$.shop')",date="json_extract("+payload+",'$.date')"
 const conditions=[],args=[]
 if(q.workshop!==undefined){conditions.push(shop+"=?");args.push(q.workshop)}
 else if(!scope.manager){if(!scope.allowed.length)return {reports:[],invalid:false,truncated:false};conditions.push(shop+" IN ("+scope.allowed.map(()=>'?').join(',')+")");args.push(...scope.allowed)}
 if(q.month!==undefined){conditions.push("substr("+ (hasBucket?"COALESCE("+date+",b.bucket_date)":date)+",1,7)=?");args.push(q.month)}
 const where=conditions.length?" WHERE "+conditions.join(' AND '):""
 const sql="SELECT i.source_sha,i.page,i.source_name,i.status,i.original_payload,i.checked_payload,"+(hasBucket?"b.bucket_date,b.precision":"NULL AS bucket_date,NULL AS precision")+" FROM saba_paper_report_inbox_v1 i"+(hasBucket?" LEFT JOIN saba_paper_date_interpretations_v1 b ON b.source_sha=i.source_sha AND b.page=i.page":"")+where+" ORDER BY i.received DESC,i.source_sha,i.page LIMIT 201"
 const result=await db.prepare(sql).bind(...args).all()
 return {...paperHistoryProjection(result.results.slice(0,200),scope,{shop:q.workshop,month:q.month}),truncated:result.results.length>200}
})
