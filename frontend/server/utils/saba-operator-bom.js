import {validateBomSnapshot} from '../../shared/saba-operator-report.mjs'

const canonical=v=>String(v??'').normalize('NFKC').replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim()
const qty=v=>String(v)
const rows=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results||[]

// Read normalized rows only for the same verified source revision. The archived
// snapshot remains the rollback path, and an incomplete or stale mirror cannot
// silently become a new formula source.
export async function readNormalizedOperatorBom(db){
 const meta=await db.prepare(`SELECT s.revision,b.source_file,b.source_sha256,b.source_date,
 json_array_length(s.payload,'$.catalog') AS expected_catalog,
 json_array_length(s.payload,'$.variants') AS expected_headers,
 (SELECT SUM(json_array_length(v.value,'$.materials')) FROM json_each(s.payload,'$.variants') v) AS expected_lines,
 json_extract(s.payload,'$.excluded') AS excluded
 FROM saba_operator_bom_snapshot s JOIN saba_bom_sources_v1 b ON b.revision=s.revision
 AND b.source_sha256=json_extract(s.payload,'$.sourceSha256') WHERE s.id=1`).first()
 if(!meta)return null
 const [members,headers,lines]=await Promise.all([
  rows(db,`SELECT m.product_code AS code,g.name,g.unit,g.active,m.source_position
  FROM saba_bom_catalog_members_v1 m JOIN goods_master g ON g.code=m.product_code
  WHERE m.revision=? ORDER BY m.source_position`,meta.revision),
  rows(db,'SELECT * FROM saba_bom_headers_v1 WHERE revision=? ORDER BY CAST(source_formula_id AS INTEGER)',meta.revision),
  rows(db,'SELECT * FROM saba_bom_lines_v1 WHERE revision=? ORDER BY CAST(source_formula_id AS INTEGER),source_row',meta.revision)
 ])
 if(members.length!==meta.expected_catalog||headers.length!==meta.expected_headers||lines.length!==meta.expected_lines||members.some((g,i)=>g.source_position!==i))return null
 const catalog=members.map(g=>({code:g.code,name:canonical(g.name),group:Number(g.code.slice(0,3)),active:g.active===1,unit:canonical(g.unit)}))
 const goods=new Map(catalog.map(g=>[g.code,g])),children=new Map()
 for(const l of lines){
  if(!goods.has(l.material_code))return null
  let a=children.get(l.source_formula_id);if(!a){a=[];children.set(l.source_formula_id,a)}
  a.push({code:l.material_code,name:goods.get(l.material_code).name,unit:l.measure_unit,quantity:qty(l.quantity),sourceRow:l.source_row})
 }
 const variants=headers.map(h=>({
  key:[h.product_code,h.source_formula_id,h.formula_code,h.version].join('|'),
  productCode:h.product_code,formulaId:h.source_formula_id,formulaCode:h.formula_code,version:h.version,
  outputUnit:h.output_unit,outputQuantity:qty(h.output_quantity),lastEdited:h.last_edited,scope:h.scope,
  workshop:h.workshop,station:h.station,materials:children.get(h.source_formula_id)||[]
 }))
 let excluded=[];if(meta.excluded)excluded=JSON.parse(meta.excluded)
 return validateBomSnapshot({schema:1,sourceFile:meta.source_file,sourceSha256:meta.source_sha256,sourceDate:meta.source_date,catalog,variants,excluded})
}

export async function readOperatorBom(db){
 // A deployment without the migration (or a new import not yet normalized)
 // must continue to serve the previously validated private snapshot.
 try{const x=await readNormalizedOperatorBom(db);if(x)return x}catch{}
 const row=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first()
 if(!row||typeof row.payload!=='string')throw Error('missing private BOM snapshot')
 let x;try{x=JSON.parse(row.payload)}catch{throw Error('invalid private BOM snapshot')}
 const normalized=validateBomSnapshot(x);if(!normalized)throw Error('invalid private BOM snapshot');return normalized
}
