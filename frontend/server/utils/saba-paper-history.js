import {paperHistoryProjection} from '../../shared/saba-paper-history.mjs'
export async function readPaperHistory(db,scope,q={}){
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_paper_report_inbox_v1','saba_paper_date_interpretations_v1','saba_paper_auto_intake_v1','saba_paper_sepidar_match_v1','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1')").all()).results.map(r=>r.name))
 if(!names.has('saba_paper_report_inbox_v1'))return {reports:[],invalid:false,truncated:false}
 const hasBucket=names.has('saba_paper_date_interpretations_v1'),payload="COALESCE(i.checked_payload,i.original_payload)",shop="json_extract("+payload+",'$.shop')",date="json_extract("+payload+",'$.date')"
 const canMatch=['saba_paper_sepidar_match_v1','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1'].every(n=>names.has(n))
 const activeAsOf=names.has('saba_sepidar_order_import_v1')?"(SELECT MAX(source_as_of) FROM saba_sepidar_order_import_v1 WHERE status='active')":"NULL"
 const matchColumn=canMatch?"CASE WHEN m.match_payload="+payload+" AND json_valid(m.match_orders) AND json_array_length(m.match_orders)>0 AND NOT EXISTS (SELECT 1 FROM json_each(m.match_orders) j WHERE NOT EXISTS (SELECT 1 FROM saba_sepidar_order_header_v1 h JOIN saba_sepidar_order_import_v1 a ON a.source_sha=h.import_sha AND a.status='active' WHERE h.order_id=json_extract(j.value,'$.orderId') AND h.order_number=json_extract(j.value,'$.orderNumber') AND h.product_code=json_extract(j.value,'$.code') AND h.display_unit=json_extract(j.value,'$.unit') AND h.actual_production=json_extract(j.value,'$.actual') AND h.actual_production>0 AND h.workshop=CAST("+shop+" AS TEXT))) THEN 1 ELSE 0 END":"0"
 const conditions=[],args=[]
 if(names.has('saba_paper_auto_intake_v1'))conditions.push("NOT EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 a WHERE a.source_sha=i.source_sha AND a.page=i.page AND a.status='native-pending')")
 if(q.workshop!==undefined){conditions.push(shop+"=?");args.push(q.workshop)}
 else if(!scope.manager){if(!scope.allowed.length)return {reports:[],invalid:false,truncated:false};conditions.push(shop+" IN ("+scope.allowed.map(()=>'?').join(',')+")");args.push(...scope.allowed)}
 if(q.month!==undefined){conditions.push("substr("+ (hasBucket?"COALESCE("+date+",b.bucket_date)":date)+",1,7)=?");args.push(q.month)}
 const where=conditions.length?" WHERE "+conditions.join(' AND '):""
 const sql="SELECT i.source_sha,i.page,i.source_name,i.status,i.original_payload,i.checked_payload,"+matchColumn+" AS registered_match,"+activeAsOf+" AS active_as_of,"+(hasBucket?"b.bucket_date,b.precision":"NULL AS bucket_date,NULL AS precision")+" FROM saba_paper_report_inbox_v1 i"+(hasBucket?" LEFT JOIN saba_paper_date_interpretations_v1 b ON b.source_sha=i.source_sha AND b.page=i.page":"")+(canMatch?" LEFT JOIN saba_paper_sepidar_match_v1 m ON m.source_sha=i.source_sha AND m.page=i.page":"")+where+" ORDER BY i.received DESC,i.source_sha,i.page LIMIT 201"
 const result=await db.prepare(sql).bind(...args).all()
 return {...paperHistoryProjection(result.results.slice(0,200),scope,{shop:q.workshop,month:q.month}),truncated:result.results.length>200}
}
