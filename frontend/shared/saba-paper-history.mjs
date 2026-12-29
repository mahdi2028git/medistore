import {solar} from './saba-survey.mjs'
import {paperRegistration} from './saba-paper-registration.mjs'
const safeText=x=>typeof x==='string'?x.slice(0,500):null
const qty=(n,raw)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:safeText(raw)
const allowedStages=new Set(['cut','work','pack'])
export function paperHistoryProjection(records,scope,filter={}){
 const reports=[];let invalid=false
 for(const r of records){
  try{
   const p=JSON.parse(r.checked_payload??r.original_payload)
   const shop=['1','2'].includes(p.shop)?p.shop:null
   if((!scope.manager&&!scope.allowed.includes(shop))||(filter.shop&&filter.shop!==shop))continue
   const date=typeof p.date==='string'&&solar(p.date)===p.date?p.date:null
   const bucket=typeof r.bucket_date==='string'&&solar(r.bucket_date)===r.bucket_date&&r.precision==='month'?r.bucket_date:null
   const precision=date?'day':bucket?'month':'unknown',month=(date??bucket)?.slice(0,7)??null
   if(filter.month&&filter.month!==month)continue
   if(!Array.isArray(p.rows)||!['pending','checked'].includes(r.status)||!Number.isInteger(r.page))throw Error()
   if(p.duplicateEvidence?.countAgain===false)continue
   const reg=paperRegistration(p,r)
   const rows=p.rows.map((x,i)=>({operationOnly:x.operationOnly===true,sepidarStatus:reg.rows[i]?.status??'review',dailyConfirmed:reg.rows[i]?.confirmed===true,code:safeText(x.code),name:safeText(x.nameRaw),quantity:qty(x.quantity,x.quantityRaw),unit:safeText(x.unit??x.unitRaw),materials:(x.materials??[]).map(m=>({code:safeText(m.code),name:safeText(m.nameRaw),net:qty(m.net,m.netRaw),waste:qty(m.waste,m.wasteRaw),unit:safeText(m.unit??m.unitRaw)}))}))
   reports.push({operationOnly:p.operationOnly===true,sepidarStatus:reg.sepidarStatus,dailyConfirmed:reg.dailyConfirmed,id:r.source_sha+':'+r.page,shop,date:date??bucket,month,precision,dateRaw:safeText(p.dateRaw),stage:allowedStages.has(p.stage)?p.stage:null,status:r.status,source:'paper',page:r.page,rows,uncertain:r.status!=='checked'||(p.uncertainty?.length??0)>0,productionEffect:false,...(scope.manager?{sourceSha256:r.source_sha,sourceName:safeText(r.source_name)}:{})})
  }catch{invalid=true}
 }
 reports.sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.page-b.page)
 return {reports,invalid}
}
