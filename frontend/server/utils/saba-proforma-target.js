import {readManualProductionTargets,manualTargetSchema} from './saba-product-targets.js'
import {mergeProformaTargets,proformaCanonical,priorProforma} from '../../shared/saba-proforma-target.mjs'
const table='saba_proforma_target_import_v1',target='saba_manual_production_targets_v1'
export const proformaSchema="CREATE TABLE IF NOT EXISTS "+table+" (workshop TEXT NOT NULL,doc_date TEXT NOT NULL,doc_no TEXT NOT NULL,month TEXT NOT NULL,fingerprint TEXT NOT NULL,token TEXT NOT NULL UNIQUE,revision INTEGER NOT NULL,rows_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(workshop,doc_date,doc_no),UNIQUE(workshop,month,fingerprint))"
export async function saveProformaTargets(db,{shop,month,doc,expectedRevision,addition}){
 if(priorProforma(doc))return {status:'already'}
 const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proformaCanonical(addition)))),b=>b.toString(16).padStart(2,'0')).join('')
 await db.prepare(manualTargetSchema).run();await db.prepare(proformaSchema).run()
 const duplicate=async()=>await db.prepare("SELECT month,fingerprint,doc_date,doc_no,revision FROM "+table+" WHERE workshop=? AND ((doc_date=? AND doc_no=?) OR (month=? AND fingerprint=?)) LIMIT 1").bind(shop,doc.date,doc.number,month,fingerprint).first()
 const old=await duplicate();if(old)return {status:old.fingerprint===fingerprint?'already':'duplicate'}
 const current=await readManualProductionTargets(db,shop,month,true)
 if(current.revision!==expectedRevision)return {status:'conflict'}
 const merged=mergeProformaTargets(current.rows,addition),token=crypto.randomUUID(),now=new Date().toISOString(),next=current.revision+1
 // D1 batch is atomic. The audit insert requires the exact target revision,
 // and the target write requires our unique audit token. Conflicting imports
 // and duplicate submissions cannot advance either side independently.
 const statements=[
 db.prepare("INSERT OR IGNORE INTO "+table+" (workshop,doc_date,doc_no,month,fingerprint,token,revision,rows_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT revision FROM "+target+" WHERE month=? AND workshop=?),0)=?").bind(shop,doc.date,doc.number,month,fingerprint,token,next,proformaCanonical(addition),now,month,shop,expectedRevision),
 db.prepare("INSERT INTO "+target+" (month,workshop,revision,rows_json,updated_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM "+table+" WHERE token=?) ON CONFLICT(month,workshop) DO UPDATE SET revision=excluded.revision,rows_json=excluded.rows_json,updated_at=excluded.updated_at WHERE "+target+".revision=?").bind(month,shop,next,JSON.stringify(merged),now,token,expectedRevision)
 ]
 const [audit,write]=await db.batch(statements)
 if(audit.meta?.changes===1&&write.meta?.changes===1)return {status:'saved',revision:next}
 const prior=await duplicate();if(prior)return {status:prior.fingerprint===fingerprint?'already':'duplicate'}
 return {status:'conflict'}
}
