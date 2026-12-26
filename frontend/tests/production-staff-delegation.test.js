import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {teamSchema,writePlanning,writeOwnerDirectoryStaff,writeScopedProductionStaff,listScopedProductionStaff,readProductionStaffDelegation} from '../server/utils/planning-model.js'
import {listOwnerAccounts} from '../server/utils/owner-user-directory.mjs'
import {readWorkshopRegistration} from '../server/utils/workshop-registration.mjs'
import {sabaProductionMenus,sabaProductionTools} from '../shared/saba-manager-navigation.mjs'
import {internalProductionScope} from '../shared/saba-internal-access.mjs'
globalThis.createError=({statusCode,message,statusMessage})=>Object.assign(new Error(message||statusMessage),{statusCode})
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);CREATE TABLE sms_customer_phones(user_id INTEGER UNIQUE,mobile TEXT)")
 for(let i=1;i<=16;i++){sql.prepare('INSERT INTO users VALUES(?,?,?,?)').run(i,'کاربر '+i,i+'@example.invalid',i===8?'admin':'customer');if(i!==11)sql.prepare('INSERT INTO customer_email_verified VALUES(?,?,1)').run(i,i+'@example.invalid')}
 for(const q of teamSchema)sql.exec(q)
 let beforeBatch=null
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({query:q,bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()},batch:async entries=>{
  if(beforeBatch&&entries.some(e=>e.query.startsWith('INSERT INTO planning_staff_role_audit_v1'))){const fn=beforeBatch;beforeBatch=null;fn()}
  sql.exec('BEGIN');try{const result=[];for(const e of entries)result.push(await e.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}
 }}
 const owner={db,admin:true,status:'admin'},person=(id,status='active')=>({db,admin:false,status,user:{id,name:'کاربر '+id,role:id===8?'admin':'customer'}})
 return {sql,db,owner,person,before(fn){beforeBatch=fn}}
}
const expected=(state,role,affiliation,delegateScope=null)=>({state,role,affiliation,delegateScope})
const pending=aff=>expected('pending','ordinary',aff)
const change=(actor,userId,action,prior,extra={})=>writeOwnerDirectoryStaff(actor,{userId,action,expected:prior,confirmed:true,...extra})
const scoped=(actor,userId,action,prior,extra={})=>writeScopedProductionStaff(actor,{userId,action,expected:prior,confirmed:true,...extra})
async function setup(f){
 const {person,owner}=f
 for(const [id,aff] of [[1,'office'],[2,'office'],[3,'office'],[4,'workshop1'],[5,'workshop2'],[6,'office'],[9,'workshop1'],[10,'workshop1'],[11,'workshop1'],[12,'workshop1'],[13,'office'],[14,'workshop2'],[15,'workshop2'],[16,'office']])await writePlanning(person(id,'unregistered'),{action:'join',affiliation:aff})
 await change(owner,1,'assign',pending('office'),{role:'ceo',affiliation:'office',delegateScope:'both'})
 await change(owner,2,'assign',pending('office'),{role:'technical',affiliation:'office',delegateScope:'workshop1'})
 await change(owner,3,'assign',pending('office'),{role:'planning_manager',affiliation:'office',delegateScope:'workshop2'})
 await change(owner,9,'assign',pending('workshop1'),{role:'sales_manager',affiliation:'office'})
 await change(owner,10,'assign',pending('workshop1'),{role:'warehouse_manager',affiliation:'workshop1'})
 await change(owner,12,'assign',pending('workshop1'),{role:'ordinary',affiliation:'workshop1'})
 await change(owner,13,'assign',pending('office'),{role:'technical',affiliation:'office'})
 await change(owner,14,'assign',pending('workshop2'),{role:'tailor',affiliation:'workshop2'})
}
test('owner explicitly designates CEO, technical and planning scopes; unrelated customer data not exposed',async()=>{
 const f=fixture(),{sql,db,owner,person}=f
 const original=sql.prepare('SELECT * FROM users ORDER BY id').all()
 await setup(f)
 assert.deepEqual(await readProductionStaffDelegation(person(1)),{role:'ceo',scope:'both',workshops:['workshop1','workshop2'],allowed:['1','2']})
 assert.equal((await readProductionStaffDelegation(person(2))).scope,'workshop1')
 assert.equal((await readProductionStaffDelegation(person(3))).scope,'workshop2')
 assert.equal(await readProductionStaffDelegation(person(13)),null)
 const ownerRows=(await listOwnerAccounts(db,{})).rows
 assert.equal(ownerRows.find(x=>x.id===1).staffRole,'ceo');assert.equal(ownerRows.find(x=>x.id===1).staffDelegationScope,'both')
 assert.equal(sql.prepare("SELECT role FROM planning_daily_roles WHERE user_id=1").get().role,'ordinary')
 assert.deepEqual(await readWorkshopRegistration(person(1)),{state:'active',path:'/production/staff'})
 assert.deepEqual(await readWorkshopRegistration(person(2)),{state:'active',path:'/production/staff'})
 assert.deepEqual(await readWorkshopRegistration(person(3)),{state:'active',path:'/production/management'})
 const a=await listScopedProductionStaff(person(2),{})
 assert.deepEqual(a.workshops,['workshop1']);assert.deepEqual(a.rows.map(x=>x.id),[11,4,12])
 assert.equal(a.rows.find(x=>x.id===11).verified,false)
 assert.doesNotMatch(JSON.stringify(a),/@example|mobile|email|customer|order|finance/)
 const ceo=await listScopedProductionStaff(person(1),{})
 assert.deepEqual(ceo.rows.map(x=>x.id).sort((a,b)=>a-b),[4,5,11,12,14,15])
 assert.deepEqual((await listScopedProductionStaff(person(2),{q:'۱۲'})).rows.map(x=>x.id),[12])
 await assert.rejects(listScopedProductionStaff(person(13),{}),{statusCode:403})
 await assert.rejects(listScopedProductionStaff(person(7),{}),{statusCode:403})
 await assert.rejects(change(person(1),4,'assign',pending('workshop1'),{role:'ceo',affiliation:'office',delegateScope:'both'}),{statusCode:403})
 await assert.rejects(change(owner,16,'assign',pending('office'),{role:'ceo',affiliation:'office'}),{statusCode:400})
 assert.deepEqual(sql.prepare('SELECT * FROM users ORDER BY id').all(),original)
 const audit=sql.prepare("SELECT a.new_role,d.new_scope FROM planning_staff_role_audit_v1 a JOIN planning_staff_delegation_audit_v1 d ON d.audit_id=a.id WHERE a.user_id=1").get()
 assert.equal(audit.new_role,'ceo');assert.equal(audit.new_scope,'both')
})
test('delegated roles only manage verified workshop applicants/staff inside scope; no self elevation, admin, office, special roles or cross-scope changes',async()=>{
 const f=fixture(),{sql,owner,person}=f;await setup(f)
 const tech=person(2),ceo=person(1),plan=person(3)
 for(const targetRole of ['ceo','technical','planning_manager','sales_manager','warehouse','warehouse_manager','accounting','admin'])await assert.rejects(scoped(ceo,4,'assign',pending('workshop1'),{role:targetRole,affiliation:'workshop1'}),{statusCode:403})
 await assert.rejects(scoped(tech,5,'assign',pending('workshop2'),{role:'workshop_lead',affiliation:'workshop2'}),{statusCode:403})
 await assert.rejects(scoped(tech,4,'assign',pending('workshop1'),{role:'workshop_lead',affiliation:'workshop2'}),{statusCode:403})
 await assert.rejects(scoped(ceo,6,'assign',pending('office'),{role:'ordinary',affiliation:'workshop1'}),{statusCode:403})
 await assert.rejects(scoped(ceo,7,'enroll',expected(null,null,null)),{statusCode:403})
 await assert.rejects(scoped(ceo,1,'assign',expected('active','ceo','office','both'),{role:'ordinary',affiliation:'workshop1'}),{statusCode:403})
 await assert.rejects(scoped(ceo,10,'assign',expected('active','warehouse_manager','workshop1'),{role:'ordinary',affiliation:'workshop1'}),{statusCode:403})
 await assert.rejects(scoped(tech,11,'assign',pending('workshop1'),{role:'ordinary',affiliation:'workshop1'}),{statusCode:409})
 await scoped(tech,4,'assign',pending('workshop1'),{role:'workshop_lead',affiliation:'workshop1'})
 assert.equal(sql.prepare('SELECT role FROM planning_daily_roles WHERE user_id=4').get().role,'workshop_lead')
 await assert.rejects(listScopedProductionStaff(person(4),{}),{statusCode:403})
 await scoped(plan,5,'assign',pending('workshop2'),{role:'tailor',affiliation:'workshop2'})
 await scoped(ceo,12,'assign',expected('active','ordinary','workshop1'),{role:'ordinary',affiliation:'workshop2'})
 await scoped(ceo,12,'revoke',expected('active','ordinary','workshop2'))
 assert.equal(sql.prepare('SELECT state FROM planning_team_members WHERE user_id=12').get().state,'revoked')
 const actors=sql.prepare("SELECT actor FROM planning_staff_role_audit_v1 WHERE actor LIKE 'production-%' ORDER BY rowid").all().map(x=>x.actor)
 assert.deepEqual(actors,['production-technical:2','production-planning_manager:3','production-ceo:1','production-ceo:1'])
 await assert.rejects(writePlanning(owner,{action:'staff-assign',userId:1,role:'ordinary',affiliation:'office'}),{statusCode:409})
 await assert.rejects(writePlanning(owner,{action:'member',userId:1,state:'active'}),{statusCode:409})
 await change(owner,1,'assign',expected('active','ceo','office','both'),{role:'ordinary',affiliation:'office'})
 assert.equal(await readProductionStaffDelegation(person(1)),null);assert.equal(sql.prepare('SELECT COUNT(*) n FROM planning_staff_delegation_v1 WHERE user_id=1').get().n,0)
})
test('revocation/scope change between preflight and atomic write prevents delegated TOCTOU grant',async()=>{
 const f=fixture(),{sql,person}=f;await setup(f)
 f.before(()=>sql.exec("UPDATE planning_team_members SET state='revoked' WHERE user_id=2"))
 await assert.rejects(scoped(person(2),4,'assign',pending('workshop1'),{role:'workshop_lead',affiliation:'workshop1'}),{statusCode:409})
 assert.equal(sql.prepare('SELECT state FROM planning_team_members WHERE user_id=4').get().state,'pending')
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_staff_role_audit_v1 WHERE user_id=4").get().n,0)
 await assert.rejects(listScopedProductionStaff(person(2),{}),{statusCode:403})
 sql.exec("DELETE FROM customer_email_verified WHERE user_id=3")
 await assert.rejects(scoped(person(3),5,'assign',pending('workshop2'),{role:'workshop_lead',affiliation:'workshop2'}),{statusCode:403})
})
test('CEO read-only calendar access and role manager nav do not enable store admin, production writes or unrelated tools',async()=>{
 const f=fixture(),{person}=f;await setup(f)
 const source=read('../server/utils/saba-internal-access.js').replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const make=Function('identity','readProductionStaffDelegation','internalProductionScope','setHeader','getMethod',source+'\nreturn requireInternalProduction')
 const get=make(async()=>person(1),readProductionStaffDelegation,internalProductionScope,()=>{},()=> 'GET')
 const scope=await get({context:{}})
 assert.equal(scope.admin,false);assert.equal(scope.manager,false);assert.equal(scope.staffRoleManager,true);assert.equal(scope.staffReadOnly,true);assert.deepEqual(scope.allowed,['1','2'])
 const post=make(async()=>person(1),readProductionStaffDelegation,internalProductionScope,()=>{},()=> 'POST')
 await assert.rejects(post({context:{}}),{statusCode:403})
 assert.equal(sabaProductionMenus(scope).length,1);assert.deepEqual(sabaProductionTools(scope).map(x=>x.href),['/production/staff'])
 assert.ok(!sabaProductionTools({manager:false,allowed:['1']}).some(x=>x.href==='/production/staff'))
 const route=read('../server/api/planning/staff-roles.post.js');assert.match(route,/identity\(event,true,\{ensureSchema:false\}\)/)
 const middleware=read('../server/middleware/saba-survey.js');assert.match(middleware,/path==='\/production\/staff'/);assert.match(middleware,/!scope.admin&&!scope.staffRoleManager/)
 const owner=read('../components/OwnerUserDirectory.vue');assert.match(owner,/مدیرعامل \(CEO\)/);assert.match(owner,/محدوده مدیریت کارکنان تولید/)
 const filename='production-staff.vue',ui=read('../pages/'+filename),{parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),{descriptor,errors}=parse(ui,{filename});assert.deepEqual(errors,[]);const script=compileScript(descriptor,{id:'staff'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'staff',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.doesNotMatch(ui,/مدیریت مدیران|\/api\/admin\/users|ایمیل یا شماره همراه/)
})
