import {validateBomSnapshot} from '../../shared/saba-operator-report.mjs'
// Provision one validated private snapshot only when the owner authorizes the storage backend.
// This read never creates a table, scans goods_master or publishes the private BOM in frontend assets.
export async function readOperatorBom(db){
 const row=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first()
 if(!row||typeof row.payload!=='string')throw Error('missing private BOM snapshot')
 let x;try{x=JSON.parse(row.payload)}catch{throw Error('invalid private BOM snapshot')}
 const normalized=validateBomSnapshot(x);if(!normalized)throw Error('invalid private BOM snapshot');return normalized
}
