import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {readReportOwnerStates} from '../../utils/saba-report-owner.js'
import {readPaperHistory} from '../../utils/saba-paper-history.js'
import {historyOwnerProjection} from '../../../shared/saba-report-owner.mjs'
import {parseReportComparison,compareProductionReport,sourceStage,websiteStage} from '../../../shared/saba-report-upload.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const scope=await requireSabaPlanningManager(event,true)
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات ثبت‌شده در دسترس نیست')
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع فایل نامعتبر')
 const length=getRequestHeader(event,'content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>50000))fail(413,'فایل بیش از حد بزرگ است')
 const bytes=await readRawBody(event,false);if(!bytes||bytes.length>50000)fail(413,'فایل بیش از حد بزرگ است')
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail(400,'ساختار گزارش نامعتبر است')}
 const report=parseReportComparison(b);if(!report)fail(400,'تاریخ، کارگاه، مرحله، واحد و تعداد را بررسی کنید')
 if(!scope.allowed.includes(report.shop))fail(403,'دسترسی این کارگاه مجاز نیست')
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_sepidar_daily_orders','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','goods_master','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(x=>x.name))
 const catalog=names.has('goods_master')?(await db.prepare("SELECT code,name,unit FROM goods_master WHERE active=1 ORDER BY code LIMIT 2501").all()).results:[]
 if(catalog.length>2500)fail(503,'فهرست کالاها نیازمند بازبینی است')
 async function sepidar(table,dated,quantity,number){
  if(!names.has(table))return {rows:[],coverage:null,truncated:false,available:false}
  const all=(await db.prepare("SELECT event_id AS id, "+number+" AS number, product_code AS code, product_name AS name, display_unit AS unit, "+quantity+" AS quantity, center_code AS center, final_equivalent AS final FROM "+table+" WHERE workshop=? AND "+dated+"=? ORDER BY event_id LIMIT 501").bind(report.shop,report.date).all()).results
  const coverage=await db.prepare("SELECT MIN("+dated+") AS firstDate, MAX("+dated+") AS lastDate, MAX(source_as_of) AS asOf FROM "+table+" WHERE workshop=?").bind(report.shop).first()
  return {rows:all.slice(0,500).map(r=>({...r,stage:sourceStage(r)})),coverage,truncated:all.length>500,available:true}
 }
 async function actualProductionOrders(){
  if(!['saba_sepidar_daily_orders','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1'].every(t=>names.has(t)))return {rows:[],available:false,truncated:false,coverage:null}
  const join=" FROM saba_sepidar_order_header_v1 h JOIN saba_sepidar_order_import_v1 i ON i.source_sha=h.import_sha AND i.status='active' JOIN saba_sepidar_daily_orders d ON d.order_id=h.order_id AND d.fiscal_period='2' AND d.order_date=h.order_date AND d.workshop=h.workshop AND d.product_code=h.product_code AND d.source_as_of=i.source_as_of"
  const all=(await db.prepare("SELECT d.event_id AS id,d.order_number AS number,h.product_code AS code,h.product_name AS name,h.display_unit AS unit,h.actual_production AS quantity,h.requested_quantity AS requested,h.normal_waste AS normalWaste,h.abnormal_waste AS abnormalWaste,d.center_code AS center,d.final_equivalent AS final"+join+" WHERE h.workshop=? AND h.order_date=? AND h.actual_production IS NOT NULL AND h.actual_production>0 ORDER BY d.event_id LIMIT 501").bind(report.shop,report.date).all()).results
  const coverage=await db.prepare("SELECT MIN(h.order_date) AS firstDate,MAX(h.order_date) AS lastDate,MAX(i.source_as_of) AS asOf"+join+" WHERE h.workshop=?").bind(report.shop).first()
  return {rows:all.slice(0,500).map(r=>({...r,stage:sourceStage(r)})),available:true,truncated:all.length>500,coverage}
 }
 const [receipt,order,actualOrder,native,paper,states]=await Promise.all([
  sepidar('saba_sepidar_daily_receipts','receipt_date','receipt_quantity','receipt_number'),
  sepidar('saba_sepidar_daily_orders','order_date','requested_quantity','order_number'),
  actualProductionOrders(),
  receivedWorkshopReports(db,names,report.date.slice(0,7),report.shop,undefined,report.date),
  readPaperHistory(db,scope,{workshop:report.shop,month:report.date.slice(0,7)}).catch(()=>({reports:[],invalid:true,truncated:false})),
  readReportOwnerStates(db,scope)
 ])
 const base=[...native.reports.map(r=>({...r,id:r.recordId,shop:report.shop})),...paper.reports]
 const website=historyOwnerProjection(base,states,scope,'visible').filter(r=>r.date===report.date&&r.shop===report.shop&&!['deleted','voided','rejected'].includes(r.status)&&(r.source!=='paper'||r.precision==='day')).flatMap(r=>r.rows.map(x=>({id:r.id,source:r.source,status:r.status,code:x.code,name:x.name,quantity:x.quantity,unit:x.unit,stage:websiteStage(x,r)})))
 const rows=compareProductionReport(report,catalog,{receipts:receipt.rows,actualOrders:actualOrder.rows,orders:order.rows,website})
 const websiteIncomplete=native.truncated||native.invalid||paper.truncated||paper.invalid
 // A bounded or invalid source cannot certify uniqueness or completeness.
 for(const row of rows)for(const [key,incomplete] of [['receipt',receipt.truncated],['order',order.truncated],['actualOrder',actualOrder.truncated],['website',websiteIncomplete]])if(incomplete&&['exact','order-only'].includes(row[key].status))row[key].status='ambiguous'
 return {rows,receiptCoverage:receipt.coverage,orderCoverage:order.coverage,actualOrderCoverage:actualOrder.coverage,actualOrderAvailable:actualOrder.available,actualOrderTruncated:actualOrder.truncated,receiptAvailable:receipt.available,orderAvailable:order.available,receiptTruncated:receipt.truncated,orderTruncated:order.truncated,websiteIncomplete,productionEffect:false,liveSepidar:false,searchMode:'local-hybrid'}
})
