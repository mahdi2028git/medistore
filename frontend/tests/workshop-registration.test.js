import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readWorkshopRegistration,requestWorkshopRegistration} from '../server/utils/workshop-registration.mjs'
import {writePlanning,teamSchema} from '../server/utils/planning-model.js'
import {assignedCustomerHome,postCustomerAuth,safeCustomerHome} from '../shared/customer-landing.mjs'
import {safeProductionReturn} from '../shared/saba-production-login.mjs'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
test('workshop registration only creates pending membership for signed-in ordinary account; no tasks, no self elevation',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);INSERT INTO users VALUES(1,'کاربر','u@example.invalid','customer'),(2,'مدیر','owner@example.invalid','admin')")
 for(const q of teamSchema)sql.exec(q)
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})});return wrap()},batch:async entries=>Promise.all(entries.map(x=>x.run()))}
 const actor={db,admin:false,user:{id:1,name:'کاربر',role:'customer'},status:'unregistered'}
 assert.deepEqual(await readWorkshopRegistration(actor),{state:'unregistered',name:'کاربر'})
 await assert.rejects(requestWorkshopRegistration(actor,{affiliation:'workshop1',role:'planning_manager'},writePlanning),{statusCode:400})
 await assert.rejects(requestWorkshopRegistration({...actor,user:null},{affiliation:'workshop1'},writePlanning),{statusCode:403})
 await assert.rejects(requestWorkshopRegistration({...actor,admin:true},{affiliation:'workshop1'},writePlanning),{statusCode:403})
 assert.equal((await requestWorkshopRegistration(actor,{affiliation:'workshop1'},writePlanning)).state,'pending')
 assert.equal(sql.prepare("SELECT affiliation FROM planning_daily_profiles WHERE user_id=1").get().affiliation,'workshop1')
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_daily_roles").get().n,0)
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM planning_team_cards").get().n,0)
 assert.equal((await requestWorkshopRegistration({...actor,status:'pending'},{affiliation:'workshop2'},writePlanning)).state,'pending')
 assert.equal(sql.prepare("SELECT affiliation FROM planning_daily_profiles WHERE user_id=1").get().affiliation,'workshop1')
 sql.exec("UPDATE planning_team_members SET state='active' WHERE user_id=1; INSERT INTO planning_daily_roles VALUES(1,'workshop_lead')")
 assert.deepEqual(await readWorkshopRegistration({...actor,status:'active'}),{state:'active',path:'/production/workshop-report?workshop=1'})
 assert.equal((await readWorkshopRegistration({...actor,admin:true})).path,'/production')
 await assert.rejects(requestWorkshopRegistration({...actor,status:'revoked'},{affiliation:'workshop2'},writePlanning),{statusCode:403})
})
test('public onboarding asks for login and old boards cannot mount; all auth return targets stay allowlisted',async()=>{
 assert.equal(postCustomerAuth('production-register'),'/production/register')
 assert.equal(postCustomerAuth('https://bad.example'),'/account')
 assert.equal(assignedCustomerHome({state:'unregistered'}).path,'/account')
 assert.equal(assignedCustomerHome({state:'active',role:'planning_manager'}).path,'/production/management')
 assert.equal(assignedCustomerHome({state:'active',role:'tailor',affiliation:'workshop2'}).path,'/production?workshop=2')
 assert.equal(assignedCustomerHome({state:'active',role:'ordinary',affiliation:'office'}).path,'/account')
 for(const alias of ['/production/team','/dashboard/planning','/production/team-archive','/dashboard/planning-legacy'])assert.equal(safeProductionReturn(alias),'/production/register')
 assert.equal(safeCustomerHome({state:'active',path:'/production/team'}),'/production/register')
 for(const p of ['../pages/planning-workbench.vue','../pages/planning-private-archive.vue']){
  const s=read(p);assert.match(s,/navigateTo\('\/production\/register'/);assert.doesNotMatch(s,/\$fetch\(|تابلوی کارها/)
 }
 const page=read('../pages/workshop-registration.vue')
 assert.match(page,/state==='unregistered'/);assert.match(page,/state==='guest'/);assert.match(page,/const login='\/panel-login'/);assert.match(page,/await redirectGuest\(\)/);assert.doesNotMatch(page,/اگر حساب ندارید، یک‌بار در مدیتوس ثبت‌نام کنید/)
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),{descriptor,errors}=parse(page,{filename:'workshop-registration.vue'});assert.deepEqual(errors,[]);const script=compileScript(descriptor,{id:'workshop-registration'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'workshop-registration.vue',id:'registration',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(read('../server/api/planning/workshop-registration.post.js'),/identity\(event,true,\{ensureSchema:false\}\)/)
 assert.match(read('../server/api/planning/workshop-registration.get.js'),/identity\(event,false,\{ensureSchema:false\}\)/)
 assert.match(read('../components/PlanningStaffManager.vue'),/\/production\/register/);assert.doesNotMatch(read('../components/PlanningStaffManager.vue'),/\/production\/team/)
})

test('server middleware redirects old public board paths before any private scope lookup',async()=>{
 const source=read('../server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 const make=Function('defineEventHandler','getRequestURL','sendRedirect','requireInternalProduction',source)
 for(const path of ['/production/team','/dashboard/planning']){
  const handler=make(f=>f,()=>({pathname:path}),(_e,to,code)=>({to,code}),()=>{throw Error('must not fetch any scope for redirect')})
  assert.deepEqual(await handler({}),{to:'/production/register',code:302})
 }
})
