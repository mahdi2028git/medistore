import {solar} from '../../shared/saba-survey.mjs'

const cutCenters=new Set(['1002','1007','1010'])
const cutStations=new Set(['11','21','31'])
const midStations=new Set(['12','22','32'])
const packingStations=new Set(['13','33','41','13-W2'])
const validQty=q=>typeof q==='number'&&Number.isFinite(q)&&q>=0
const validDate=(date,month)=>typeof date==='string'&&solar(date)===date&&date.slice(0,7)===month
const text=(v,max=160)=>typeof v==='string'?v.slice(0,max):''
function historyStage(r){
 if(r.final_equivalent===1)return 'finished'
 if(cutCenters.has(String(r.center_code)))return 'cut'
 if(String(r.center_code)==='1011')return 'intermediate'
 return 'other'
}
function registeredStage(r,x){
 // Native source preserves the verified operator stage. Pending/rejected/unaudited status is not promoted.
 if(r.source==='inbox'&&r.native===true)return x.stage==='cut'?'cut':x.stage==='work'?'intermediate':x.stage==='pack'?'finished':'other'
 const station=String(x.station||'')
 if(cutStations.has(station))return 'cut'
 if(midStations.has(station))return 'intermediate'
 if(r.kind==='packing'&&packingStations.has(station))return 'finished'
 return 'other'
}
export function unifiedProductionReports(historical,received,month,workshop){
 const rows=[],ids=new Set()
 let invalid=false
 function add(row){
  if(!validDate(row.date,month)||row.workshop!==workshop||!row.id||!row.code||!row.unit||!validQty(row.quantity)){invalid=true;return}
  if(ids.has(row.id))return
  ids.add(row.id);rows.push(row)
 }
 for(const r of historical?.productionReceipts??historical?.receipts??[]){
  add({id:'history:'+r.event_id,date:r.production_date??r.receipt_date,receiptDate:r.receipt_date,workshop:String(r.workshop),code:text(r.product_code,32),name:text(r.product_name),stage:historyStage(r),businessStage:String(r.workshop)==='1'&&String(r.center_code)==='1005'&&(r.display_unit||r.source_unit)==='عدد'?'intermediate':historyStage(r),stageLabel:text(r.stage),quantity:r.receipt_quantity,unit:text(r.display_unit||r.source_unit,16),source:'history',status:'recorded',sourceRef:text(r.event_id),sourceFile:text(r.source_file),sourceRow:r.source_row??null,sourceUnit:text(r.source_unit,16),orderNumber:text(r.order_number,32),receiptNumber:text(r.receipt_number,32),netMeters:null,wasteMeters:null,cutLengthMeters:null,cutLengths:null,rollCount:null})
 }
 for(const r of received?.reports??[]){
  const state=['approved','registered','pending','rejected'].includes(r.status)?r.status:'unknown'
  for(const [i,x] of (r.rows??[]).entries()){
   const id=x.recordId||[r.recordId,i].join(':')
   // Records without a stable identity are not promoted to confirmed quantities.
   if(!r.recordId&&!x.recordId){invalid=true;continue}
   add({id:r.source+':'+id,date:r.date,workshop,code:text(x.code,32),name:text(x.name),stage:registeredStage(r,x),businessStage:workshop==='1'&&registeredStage(r,x)==='finished'&&x.unit==='عدد'?'intermediate':registeredStage(r,x),stageLabel:text(x.station,16),quantity:x.quantity,unit:text(x.unit,16),source:r.source,status:state,sourceRef:text(id),sourceFile:'',sourceRow:null,sourceUnit:text(x.unit,16),orderNumber:'',receiptNumber:'',netMeters:x.netMeters??null,wasteMeters:x.wasteMeters??null,cutLengthMeters:x.cutLengthMeters??null,cutLengths:x.cutLengths??null,rollCount:x.rollCount??null})
  }
 }
 // Matching quantities from different sources may describe one physical output.
 // Preserve them separately and flag for reconciliation; never sum these rows.
 const groups=new Map()
 for(const r of rows){
  if(!['recorded','approved','registered'].includes(r.status))continue
  const key=[r.date,r.code,r.stage,r.unit,r.quantity].join('|')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 for(const group of groups.values())if(new Set(group.map(r=>r.source)).size>1)for(const r of group)r.requiresReconciliation=true
 rows.sort((a,b)=>b.date.localeCompare(a.date)||a.code.localeCompare(b.code)||a.id.localeCompare(b.id))
 return {rows,invalid:invalid||!!historical?.invalid||!!received?.invalid,truncated:!!historical?.truncated||!!received?.truncated,aggregation:'source-separated'}
}

