import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {teamSchema,readPlanning,writePlanning} from '../server/utils/planning-model.js'
import {internalProductionScope} from '../shared/saba-internal-access.mjs'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})
test('unverified or stale contact cannot be promoted; SMS or current Google proof permits owner assignment only',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);INSERT INTO users VALUES(1,'Pending','a@example.invalid','customer'),(2,'Phone','phone@sms.meditoos.invalid','customer'),(3,'Google','g@example.invalid','customer'),(4,'Admin','admin@example.invalid','admin');CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);INSERT INTO customer_email_verified VALUES(1,'old@example.invalid',1),(4,'admin@example.invalid',1);CREATE TABLE customer_google_identities(user_id INTEGER,email TEXT);INSERT INTO customer_google_identities VALUES(3,'g@example.invalid');CREATE TABLE sms_customer_phones(user_id INTEGER,mobile TEXT);INSERT INTO sms_customer_phones VALUES(2,'fixture');")
 for(const s of teamSchema)sql.exec(s)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()},batch:async entries=>Promise.all(entries.map(x=>x.run()))}
 const owner={db,admin:true,status:'admin'},person=(id,status)=>({db,admin:false,status,user:{id,name:'Fixture'}})
 for(const id of [1,2,3,4])await writePlanning(person(id,'unregistered'),{action:'join',affiliation:'workshop1',role:'planning_manager'})
 const request={action:'staff-assign',userId:1,role:'workshop_lead',affiliation:'workshop2'}
 assert.deepEqual(Object.keys(await readPlanning(person(1,'pending'),{})),['status','user'])
 await assert.rejects(readPlanning(person(1,'pending'),{staff:'1'}),{statusCode:403})
 await assert.rejects(writePlanning(owner,request),{statusCode:409})
 await assert.rejects(writePlanning(owner,{action:'member',userId:1,state:'active'}),{statusCode:409})
 await assert.rejects(writePlanning(owner,{...request,userId:4}),{statusCode:409})
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_daily_roles").get().n,0)
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_team_members WHERE state='active'").get().n,0)
 await writePlanning(owner,{...request,userId:2})
 assert.equal(sql.prepare("SELECT state FROM planning_team_members WHERE user_id=2").get().state,'active')
 const scope=internalProductionScope(person(2,'active'),'workshop_lead','workshop2')
 assert.deepEqual(scope.allowed,['2']);assert.equal(scope.manager,false)
 await assert.rejects(writePlanning(person(2,'active'),{...request,userId:3}),{statusCode:403})
 await assert.rejects(writePlanning(person(2,'active'),{action:'affiliation',affiliation:'workshop1'}),{statusCode:403})
 await writePlanning(owner,{...request,userId:3,role:'sales_manager',affiliation:'office'})
 const data=await readPlanning(owner,{staff:'1'})
 assert.equal(data.staff.find(r=>r.id===1).verified,0)
 assert.equal(data.staff.find(r=>r.id===2).verified,1)
 assert.equal(data.staff.find(r=>r.id===2).email,null)
 assert.equal(data.staff.find(r=>r.id===3).role,'sales_manager')
 assert.deepEqual(internalProductionScope(person(3,'active'),'ordinary','office').allowed,[])
 await assert.rejects(writePlanning(owner,{...request,userId:3,role:'admin',affiliation:'office'}),{statusCode:400})
 await writePlanning(owner,{action:'member',userId:2,state:'revoked'})
 assert.equal(sql.prepare("SELECT state FROM planning_team_members WHERE user_id=2").get().state,'revoked')
})
test('dashboard renders only one owner staff entry and no legacy manager invitation label',async()=>{
 const page=readFileSync(new URL('../pages/dashboard.vue',import.meta.url),'utf8')
 assert.doesNotMatch(page,/مدیریت مدیران و دعوت کاربر/)
 assert.match(page,/OwnerUserDirectory v-if="tab==='staff'&&!demoMode&&account\?\.role==='admin'"/)
 assert.equal((page.match(/<OwnerUserDirectory\b/g)||[]).length,1)
 assert.doesNotMatch(page,/<PlanningStaffManager\b/)
 const filename='PlanningStaffManager.vue',src=readFileSync(new URL('../components/'+filename,import.meta.url),'utf8')
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),{descriptor,errors}=parse(src,{filename});assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'staff'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'staff',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
})
