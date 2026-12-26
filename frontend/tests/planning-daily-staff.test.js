import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {teamSchema,readPlanning,writePlanning} from '../server/utils/planning-model.js'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})
test('staff registration, scope, role admin only, work logs remain personal by default',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users (id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT DEFAULT 'customer');INSERT INTO users(id,name,email) VALUES (1,'Staff A','a@example.invalid'),(2,'Staff B','b@example.invalid');CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);INSERT INTO customer_email_verified SELECT id,email,1 FROM users;")
 for(const s of teamSchema)sql.exec(s)
 const db={prepare(q){
  const stmt=sql.prepare(q)
  const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})})
  return wrap()
 },batch:async entries=>Promise.all(entries.map(x=>x.run()))}
 const admin={db,status:'admin',admin:true}
 const person=(id,status)=>({db,admin:false,status,user:{id,name:'Staff '+id}})
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const entry=(id)=>({action:'daily-create',id:'a'.repeat(35)+id,day,title:'Fixture '+id,status:'done',quantity:0,unit:'عدد',note:'',userId:999,affiliation:'office'})
 for(const id of [1,2]){
  await writePlanning(person(id,'unregistered'),{action:'join',affiliation:'workshop'+id,role:'planning_manager'})
  await assert.rejects(readPlanning(person(id,'pending'),{daily:'1'}),{statusCode:403})
  await writePlanning(admin,{action:'member',userId:id,state:'active'})
  await writePlanning(person(id,'active'),entry(id))
  await writePlanning(person(id,'active'),entry(id))
 }
 const a=person(1,'active')
 const scope=()=>readPlanning(a,{daily:'1',affiliation:'workshop2'})
 await assert.rejects(writePlanning(a,{action:'affiliation',affiliation:'workshop2'}),{statusCode:403})
 await assert.rejects(readPlanning(a,{staff:'1'}),{statusCode:403})
 assert.deepEqual((await scope()).entries.map(r=>r.title),['Fixture 1'])
 assert.equal((await scope()).role,'ordinary')
 assert.equal((await scope()).entries[0].quantity,0)
 await assert.rejects(writePlanning(a,{action:'daily-role',userId:1,affiliation:'office',role:'planning_manager'}),{statusCode:403})
 await writePlanning(admin,{action:'daily-role',userId:1,affiliation:'workshop1',role:'workshop_lead'})
 assert.deepEqual((await scope()).entries.map(r=>r.title),['Fixture 1'])
 await assert.rejects(writePlanning(a,{action:'affiliation',affiliation:'workshop2'}),{statusCode:403})
 await writePlanning(admin,{action:'daily-role',userId:1,affiliation:'office',role:'planning_manager'})
 assert.deepEqual((await scope()).entries.map(r=>r.title),['Fixture 2'])
 assert.equal((await readPlanning(a,{daily:'1'})).entries.length,2)
 for(const role of ['warehouse','warehouse_manager','technical','accounting','tailor']){
  await writePlanning(admin,{action:'daily-role',userId:1,affiliation:'workshop1',role})
  assert.deepEqual((await scope()).entries.map(r=>r.title),['Fixture 1'])
 }
 await assert.rejects(writePlanning(admin,{action:'staff-assign',userId:1,affiliation:'workshop1',role:'sales_manager'}),{statusCode:400})
 await writePlanning(admin,{action:'staff-assign',userId:1,affiliation:'office',role:'sales_manager'})
 assert.equal((await readPlanning(a,{daily:'1'})).role,'sales_manager')
 assert.equal(sql.prepare('SELECT role FROM planning_daily_roles WHERE user_id=1').get().role,'ordinary')
 assert.equal((await readPlanning(admin,{staff:'1'})).staff.find(r=>r.id===1).role,'sales_manager')
 await writePlanning(admin,{action:'staff-assign',userId:1,affiliation:'workshop1',role:'warehouse_manager'})
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM planning_sales_staff').get().n,0)
 await writePlanning(admin,{action:'member',userId:1,state:'revoked'})
 await assert.rejects(writePlanning(a,entry(3)),{statusCode:409})
 await assert.rejects(readPlanning(person(1,'revoked'),{daily:'1'}),{statusCode:403})
 assert.equal((await readPlanning(admin,{daily:'1'})).entries.length,2)
})
