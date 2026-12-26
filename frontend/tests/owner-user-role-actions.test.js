import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {teamSchema,writeOwnerDirectoryStaff,writePlanning} from '../server/utils/planning-model.js'
import {listOwnerAccounts} from '../server/utils/owner-user-directory.mjs'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);INSERT INTO users VALUES(1,'Verified','first@example.invalid','customer'),(2,'Phone','phone@sms.meditoos.invalid','customer'),(3,'Unverified','unverified@example.invalid','customer'),(4,'Google','google@example.invalid','customer'),(5,'System','system@example.invalid','admin');CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);INSERT INTO customer_email_verified VALUES(1,'first@example.invalid',1),(3,'stale@example.invalid',1),(5,'system@example.invalid',1);CREATE TABLE customer_google_identities(user_id INTEGER,email TEXT);INSERT INTO customer_google_identities VALUES(4,'google@example.invalid');CREATE TABLE sms_customer_phones(user_id INTEGER UNIQUE,mobile TEXT);INSERT INTO sms_customer_phones VALUES(2,'09120000000');")
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()},batch:async entries=>{
  sql.exec('BEGIN')
  try{const results=[];for(const e of entries)results.push(await e.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}
 }}
 const owner={db,admin:true,status:'admin'},staff={db,admin:false,status:'active',user:{id:2,name:'Fake'}}
 return {sql,db,owner,staff}
}
const empty={state:null,role:null,affiliation:null}
const pending={state:'pending',role:'ordinary',affiliation:null}
const role=(state,role,affiliation)=>({state,role,affiliation})
const action=(a,userId,action,expected,extra={})=>writeOwnerDirectoryStaff(a,{userId,action,expected,confirmed:true,...extra})
test('owner directly enrolls verified account pending, confirms role and scope, changes role, revokes; all auditable and no credentials changed',async()=>{
 const {sql,db,owner}=fixture()
 const initial=sql.prepare('SELECT * FROM users ORDER BY id').all()
 assert.deepEqual(await action(owner,1,'enroll',empty),{ok:true,id:1,state:'pending'})
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_team_members WHERE state='active'").get().n,0)
 let row=(await listOwnerAccounts(db,{})).rows.find(x=>x.id===1)
 assert.deepEqual({state:row.staffState,role:row.staffRole,affiliation:row.staffAffiliation},pending)
 await assert.rejects(action(owner,1,'assign',empty,{role:'workshop_lead',affiliation:'workshop1'}),{statusCode:409})
 await assert.rejects(action(owner,1,'assign',pending,{role:'workshop_lead',affiliation:'office'}),{statusCode:400})
 await assert.rejects(action(owner,1,'assign',pending,{confirmed:false,role:'workshop_lead',affiliation:'workshop1'}),{statusCode:400})
 await action(owner,1,'assign',pending,{role:'workshop_lead',affiliation:'workshop2'})
 row=(await listOwnerAccounts(db,{})).rows.find(x=>x.id===1)
 assert.equal(row.staffState,'active');assert.equal(row.staffRole,'workshop_lead');assert.equal(row.staffAffiliation,'workshop2')
 await assert.rejects(action(owner,1,'assign',pending,{role:'accounting',affiliation:'office'}),{statusCode:409})
 await action(owner,1,'assign',role('active','workshop_lead','workshop2'),{role:'sales_manager',affiliation:'office'})
 row=(await listOwnerAccounts(db,{})).rows.find(x=>x.id===1)
 assert.equal(row.staffRole,'sales_manager')
 await action(owner,1,'assign',role('active','sales_manager','office'),{role:'ordinary',affiliation:'office'})
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM planning_sales_staff').get().n,0)
 // A user losing verified contact remains revocable, never grantable.
 sql.exec("DELETE FROM customer_email_verified WHERE user_id=1")
 await assert.rejects(action(owner,1,'assign',role('active','ordinary','office'),{role:'planning_manager',affiliation:'office'}),{statusCode:409})
 await action(owner,1,'revoke',role('active','ordinary','office'))
 assert.equal(sql.prepare('SELECT state FROM planning_team_members WHERE user_id=1').get().state,'revoked')
 const audit=sql.prepare('SELECT action,actor,old_state,old_role,new_state,new_role,new_affiliation FROM planning_staff_role_audit_v1 ORDER BY rowid').all()
 assert.equal(audit.length,5);assert.deepEqual(audit.map(x=>x.action),['enroll','assign','assign','assign','revoke'])
 assert.equal(audit[0].old_state,null);assert.equal(audit[0].new_state,'pending');assert.equal(audit[1].old_state,'pending');assert.equal(audit[1].new_affiliation,'workshop2');assert.equal(audit[2].old_role,'workshop_lead');assert.equal(audit[3].old_role,'sales_manager');assert.equal(audit[4].new_state,'revoked');assert.ok(audit.every(x=>x.actor==='owner-admin'))
 assert.deepEqual(sql.prepare('SELECT * FROM users ORDER BY id').all(),initial)
})
test('server refuses unverified accounts, system accounts, stale state, and non-owner; accepts independently verified phone/Google',async()=>{
 const {sql,db,owner,staff}=fixture()
 await assert.rejects(action(staff,1,'enroll',empty),{statusCode:403})
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='planning_staff_role_audit_v1'").get().n,0)
 for(const id of [3,5,99])await assert.rejects(action(owner,id,'enroll',empty),{statusCode:409})
 await action(owner,2,'enroll',empty);await action(owner,4,'enroll',empty)
 await assert.rejects(action(owner,2,'enroll',empty),{statusCode:409})
 await action(owner,2,'assign',pending,{role:'warehouse_manager',affiliation:'workshop1'})
 await action(owner,4,'assign',pending,{role:'technical',affiliation:'office'})
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_staff_role_audit_v1").get().n,4)
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_team_members").get().n,2)
 // Existing staff manager still uses the shared role/scope operation.
 await writePlanning(owner,{action:'staff-assign',userId:2,role:'tailor',affiliation:'workshop1'})
 assert.equal((await listOwnerAccounts(db,{})).rows.find(x=>x.id===2).staffRole,'tailor')
})
test('route checks same-origin owner before touching request or database; directory offers direct confirmed actions',async()=>{
 const source=read('../server/api/admin/users/role.post.js')
 const fn=Function('defineEventHandler','requireCatalogAdmin','getDB','readRawBody','writeOwnerDirectoryStaff',source.replace(/^import .*$/gm,'').replace('export default','return'))
 let touched=false
 const handler=fn(x=>x,async(_,checkOrigin)=>{assert.equal(checkOrigin,true);throw {statusCode:403}},()=>{touched=true},()=>{touched=true},()=>{touched=true})
 await assert.rejects(handler({}),{statusCode:403});assert.equal(touched,false)
 const ui=read('../components/OwnerUserDirectory.vue')
 assert.match(ui,/\/api\/admin\/users\/role/);assert.match(ui,/تغییر نقش/);assert.match(ui,/تأیید عضویت و نقش/);assert.match(ui,/تأیید همراه یا ایمیل لازم است/);assert.match(ui,/roleDraft.confirmed/)
})
