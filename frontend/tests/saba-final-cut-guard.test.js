import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {finalGownRequirements,reservationSchema,reservationIndex,stockSourceSql,stockGateSql,reserveSql,finalCutInsertSql} from '../server/utils/saba-final-cut-guard.js'
import {reviewAuditSchema} from '../shared/saba-operator-report-review.mjs'
const cut=(code,expected,net=expected,waste=0)=>({code,expected,net,waste,unit:'عدد'})
const gown=(code='3010002',name='گان بیمار تک',materials=[cut('2040002',10)],stage='pack')=>({stage,productCode:code,productName:name,formula:{scope:'whole-product'},materials})
test('only final gown and gown sets reserve exact cut codes, aggregate rows, gross and minimum',()=>{
 const rows=[gown(),gown('4010001','ست گان کلاه شلوار',[cut('2040002',10,8,2),cut('2050010',20,21,1),cut('2070004',10),cut('3030003',10)]),gown('3010002','گان بیمار',[cut('2040002',300)],'work'),gown('2040002','برش گان',[cut('2040002',300)],'cut'),gown('4020001','ست ملحفه',[cut('2040002',300)]),gown('4019000','ملحفه',[cut('2040002',300)])]
 assert.deepEqual(finalGownRequirements({rows}),{items:[{code:'2040002',quantity:22},{code:'2050010',quantity:22},{code:'2070004',quantity:10}]})
 assert.deepEqual(finalGownRequirements({rows:[gown('4010010','ست گان MRI',[cut('2040027',5)])]}),{items:[{code:'2040027',quantity:5}]})
 assert.deepEqual(finalGownRequirements({rows:[{...gown(),formula:null}]}),{error:'cut-model'})
 assert.deepEqual(finalGownRequirements({rows:[gown('3010002','گان',[cut('2070004',10)])]}),{error:'cut-model'})
 assert.deepEqual(finalGownRequirements({rows:[gown('3010002','گان',[cut('2040002',10,null,0)])]}),{error:'cut-quantity'})
})
const sha='a'.repeat(64),next='b'.repeat(64)
const scope='company-total; no warehouse field; file cutoff not stated'
function fixture(){
 const db=new DatabaseSync(':memory:')
 db.exec(`CREATE TABLE saba_sepidar_kardex_import_v1(source_sha TEXT PRIMARY KEY,received_date TEXT,created_at TEXT,scope TEXT,expected_rows INT,status TEXT);
 CREATE TABLE saba_sepidar_kardex_balance_v1(source_sha TEXT,code TEXT,unit TEXT,balance REAL,PRIMARY KEY(source_sha,code));
 CREATE TABLE saba_daily_inbox(request_id TEXT PRIMARY KEY,received INT,status TEXT,payload TEXT);`)
 db.exec(reservationSchema);db.exec(reservationIndex);db.exec(reviewAuditSchema)
 db.prepare('INSERT INTO saba_sepidar_kardex_import_v1 VALUES (?,?,?,?,?,?)').run(sha,'1405/10/08','1',scope,2,'verified')
 db.prepare('INSERT INTO saba_sepidar_kardex_balance_v1 VALUES (?,?,?,?)').run(sha,'2040002','عدد',10)
 db.prepare('INSERT INTO saba_sepidar_kardex_balance_v1 VALUES (?,?,?,?)').run(sha,'2040027','عدد',100)
 return db
}
const base="INSERT INTO saba_daily_inbox(request_id,received,status,payload) SELECT ?,1,'pending',? WHERE 1=1 ON CONFLICT(request_id) DO NOTHING"
function insert(db,id,items,source=sha,payload=id){
 const json=JSON.stringify(items)
 db.exec('BEGIN IMMEDIATE')
 try{
  const result=db.prepare(finalCutInsertSql(base,{items})).run(id,payload,source,json,source)
  db.prepare(reserveSql).run(id,source,json,id,payload)
  db.exec('COMMIT');return result.changes
 }catch(e){db.exec('ROLLBACK');throw e}
}
const need=(quantity,code='2040002')=>[{code,quantity}]
test('atomic SQL accepts only one of two claims sharing same previous stock; replay and rejected review are safe',()=>{
 const db=fixture()
 assert.equal(db.prepare(stockSourceSql).get().source_sha,sha)
 // Both requests observe the same balance before either inserts; predicate
 // is reevaluated inside each transaction, never just against a stale read.
 assert.equal(insert(db,'a',need(7)),1)
 assert.equal(insert(db,'b',need(7)),0)
 assert.equal(insert(db,'a',need(7)),0)
 assert.equal(db.prepare('SELECT count(*) n FROM saba_final_cut_reservation_v1').get().n,1)
 assert.equal(insert(db,'b',need(3)),1)
 db.prepare("UPDATE saba_daily_inbox SET status='rejected' WHERE request_id='a'").run()
 assert.equal(insert(db,'c',need(7)),0) // raw status alone cannot release
 db.prepare('INSERT INTO saba_operator_report_review_audit VALUES (?,?,?,?,?,?)').run('a','rejected',1,'catalog-admin','reason','a')
 assert.equal(insert(db,'c',need(7)),1)
 assert.equal(insert(db,'d',need(1)),0)
 assert.equal(insert(db,'e',need(100,'2040027')),1) // exact variant remains separate
 db.close()
})
test('absent code/unit/invalid snapshot fail closed and reservations remain across new un-reconciled snapshot',()=>{
 const db=fixture()
 assert.equal(insert(db,'a',need(8)),1)
 assert.equal(insert(db,'missing',need(1,'2040026')),0)
 db.prepare('UPDATE saba_sepidar_kardex_balance_v1 SET unit=? WHERE code=?').run('متر','2040027')
 assert.equal(insert(db,'wrongunit',need(1,'2040027')),0)
 db.prepare('INSERT INTO saba_sepidar_kardex_import_v1 VALUES (?,?,?,?,?,?)').run(next,'1405/10/09','2',scope,1,'verified')
 assert.equal(db.prepare(stockSourceSql).get(),undefined)
 assert.equal(insert(db,'incomplete',need(1),next),0)
 db.prepare('INSERT INTO saba_sepidar_kardex_balance_v1 VALUES (?,?,?,?)').run(next,'2040002','عدد',10)
 assert.equal(insert(db,'oldsource',need(1),sha),0)
 assert.equal(insert(db,'held',need(3),next),0)
 assert.equal(insert(db,'remaining',need(2),next),1)
 db.close()
})
