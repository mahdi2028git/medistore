import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readOperatorBom,readNormalizedOperatorBom} from '../server/utils/saba-operator-bom.js'
import {expectedQuantity} from '../shared/saba-operator-report.mjs'

const catalog=[
 {code:'3010001',name:'گان نمونه',group:301,active:true,unit:'عدد'},
 {code:'1010001',name:'اسپان نمونه',group:101,active:true,unit:'متر'},
 {code:'2040001',name:'برش گان نمونه',group:204,active:true,unit:'عدد'}
]
const variant=(id,product,material,scope,quantity)=>({key:[product.code,id,id,'1'].join('|'),productCode:product.code,formulaId:id,formulaCode:id,version:'1',outputUnit:product.unit,outputQuantity:'1',lastEdited:null,scope,workshop:scope==='cut-station'?'1':null,station:scope==='cut-station'?'11':null,materials:[{code:material.code,name:material.name,unit:material.unit,quantity,sourceRow:Number(id)}]})
const snapshot={schema:1,sourceFile:'synthetic.xls',sourceSha256:'a'.repeat(64),sourceDate:'1405/10/02',catalog,variants:[variant('1',catalog[0],catalog[2],'whole-product','1'),variant('2',catalog[2],catalog[1],'cut-station','1.6')],excluded:[]}
function fixture(migrate=true){
 const sql=new DatabaseSync(':memory:')
 sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE goods_master(code TEXT NOT NULL,name TEXT NOT NULL,unit TEXT,active INTEGER NOT NULL); CREATE TABLE saba_operator_bom_snapshot(id INTEGER PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER NOT NULL)")
 for(const g of catalog)sql.prepare("INSERT INTO goods_master VALUES(?,?,?,1)").run(g.code,g.name,g.unit)
 sql.prepare("INSERT INTO saba_operator_bom_snapshot VALUES(1,?,1)").run(JSON.stringify(snapshot))
 const migration=readFileSync(new URL('../../backend/saba-bom-3nf-v1.sql',import.meta.url),'utf8')
 if(migrate)sql.exec(migration)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)})});return wrap()}}
 return {sql,db,migration}
}
test('normalized source reconstructs the exact prior report catalog and amounts',async()=>{
 const {sql,db,migration}=fixture()
 assert.deepEqual(await readNormalizedOperatorBom(db),snapshot)
 assert.deepEqual(await readOperatorBom(db),snapshot)
 assert.equal(expectedQuantity(25,'1','1.6'),40)
 assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[])
 sql.exec(migration)
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM saba_bom_lines_v1').get().n,2)
})
test('cycles and duplicate goods codes are rejected without changing counts',()=>{
 const {sql}=fixture()
 assert.throws(()=>sql.exec("INSERT INTO saba_bom_lines_v1 VALUES(1,'2',3,'3010001','عدد',1)"),/BOM cycle is not allowed/)
 assert.throws(()=>sql.exec("INSERT INTO saba_bom_lines_v1 VALUES(1,'2',3,'2040001','عدد',1)"),/BOM cycle is not allowed/)
 assert.throws(()=>sql.exec("UPDATE saba_bom_lines_v1 SET material_code='3010001' WHERE source_formula_id='2'"),/BOM cycle is not allowed/)
 assert.throws(()=>sql.exec("INSERT INTO goods_master VALUES('3010001','duplicate','عدد',1)"),/UNIQUE/)
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM saba_bom_lines_v1').get().n,2)
})
test('missing migration, incomplete normalized mirror and new revision preserve legacy behavior',async()=>{
 let f=fixture(false);assert.deepEqual(await readOperatorBom(f.db),snapshot)
 f=fixture();f.sql.exec("DELETE FROM saba_bom_lines_v1 WHERE source_formula_id='2'")
 assert.equal(await readNormalizedOperatorBom(f.db),null)
 assert.deepEqual(await readOperatorBom(f.db),snapshot)
 f=fixture();f.sql.exec('UPDATE saba_operator_bom_snapshot SET revision=2')
 assert.equal(await readNormalizedOperatorBom(f.db),null)
 assert.deepEqual(await readOperatorBom(f.db),snapshot)
})
