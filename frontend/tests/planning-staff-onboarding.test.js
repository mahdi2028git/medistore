import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {teamSchema,readPlanning,writePlanning} from '../server/utils/planning-model.js'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})
test('owner finds exact verified contact and enrolls existing account pending; never creates credentials or grants privileges',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);INSERT INTO users VALUES(1,'Email','email@example.invalid','customer'),(2,'Phone','phone@sms.meditoos.invalid','customer'),(3,'Unverified','unverified@example.invalid','customer'),(4,'Google','google@example.invalid','customer'),(5,'Admin','admin@example.invalid','admin'),(6,'Alternate','alt@example.invalid','customer');CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);INSERT INTO customer_email_verified VALUES(1,'email@example.invalid',1),(3,'old@example.invalid',1),(5,'admin@example.invalid',1);CREATE TABLE customer_google_identities(user_id INTEGER,email TEXT);INSERT INTO customer_google_identities VALUES(4,'google@example.invalid');CREATE TABLE sms_customer_phones(user_id INTEGER,mobile TEXT);INSERT INTO sms_customer_phones VALUES(2,'09120000000'),(6,'09120000001');")
 for(const s of teamSchema)sql.exec(s)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()},batch:async entries=>Promise.all(entries.map(x=>x.run()))}
 const owner={db,admin:true,status:'admin'},staff={db,admin:false,status:'active',user:{id:2,name:'Fake'}}
 const find=contact=>writePlanning(owner,{action:'staff-find',contact})
 const enroll=(contact,userId)=>writePlanning(owner,{action:'staff-enroll',contact,userId})
 assert.deepEqual((await find('EMAIL@EXAMPLE.INVALID')).found,{id:1,name:'Email',state:null,contactHint:'email@example.invalid'})
 assert.deepEqual((await find('+۹۸ ۹۱۲۰۰۰۰۰۰۰')).found,{id:2,name:'Phone',state:null,contactHint:'••••0000'})
 assert.equal((await find('google@example.invalid')).found.id,4)
 for(const x of ['unverified@example.invalid','alt@example.invalid','admin@example.invalid','phone@sms.meditoos.invalid','missing@example.invalid','old@example.invalid','09120000009'])assert.equal((await find(x)).found,null)
 await assert.rejects(find('email'),{statusCode:400})
 await assert.rejects(writePlanning(staff,{action:'staff-find',contact:'email@example.invalid'}),{statusCode:403})
 await assert.rejects(writePlanning(staff,{action:'staff-enroll',contact:'email@example.invalid',userId:1}),{statusCode:403})
 assert.equal((await readPlanning(owner,{staff:'1'})).staff.length,0)
 await assert.rejects(enroll('email@example.invalid',2),{statusCode:409})
 sql.exec("UPDATE users SET email='changed@example.invalid' WHERE id=1")
 await assert.rejects(enroll('email@example.invalid',1),{statusCode:409})
 assert.deepEqual(await enroll('09120000000',2),{ok:true,id:2,state:'pending'})
 assert.deepEqual(await enroll('09120000000',2),{ok:true,id:2,state:'pending'})
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM users").get().n,6)
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_daily_roles").get().n,0)
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_team_members WHERE state='active'").get().n,0)
 assert.equal((await readPlanning(owner,{staff:'1'})).staff[0].state,'pending')
 await writePlanning(owner,{action:'staff-assign',userId:2,role:'workshop_lead',affiliation:'workshop2'})
 assert.equal((await find('09120000000')).found.state,'active')
 await writePlanning(owner,{action:'member',userId:2,state:'revoked'})
 assert.deepEqual(await enroll('09120000000',2),{ok:true,id:2,state:'revoked'})
 assert.equal(sql.prepare("SELECT state FROM planning_team_members WHERE user_id=2").get().state,'revoked')
})
test('new staff onboarding compiles in existing owner UI and offers explicit self-registration link',async()=>{
 const filename='PlanningStaffManager.vue',src=readFileSync(new URL('../components/'+filename,import.meta.url),'utf8')
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),{descriptor,errors}=parse(src,{filename});assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'staff-onboard'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'staff-onboard',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(src,/ثبت مدیر یا کاربر جدید/);assert.match(src,/action:'staff-find'/);assert.match(src,/action:'staff-enroll'/);assert.match(src,/کپی لینک ثبت‌نام/)
 assert.doesNotMatch(src,/type="password"/)
})
