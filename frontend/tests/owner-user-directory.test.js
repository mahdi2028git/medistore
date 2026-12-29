import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {listOwnerAccounts} from '../server/utils/owner-user-directory.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT,password_hash TEXT,salt TEXT); CREATE TABLE sms_customer_phones(user_id INTEGER UNIQUE,mobile TEXT);CREATE TABLE customer_email_verified(user_id INTEGER PRIMARY KEY,email TEXT,verified_at INTEGER);CREATE TABLE customer_google_identities(user_id INTEGER UNIQUE,email TEXT);CREATE TABLE planning_team_members(user_id INTEGER PRIMARY KEY,state TEXT);CREATE TABLE planning_daily_profiles(user_id INTEGER PRIMARY KEY,affiliation TEXT);CREATE TABLE planning_daily_roles(user_id INTEGER PRIMARY KEY,role TEXT);CREATE TABLE planning_sales_staff(user_id INTEGER PRIMARY KEY);")
 const add=sql.prepare("INSERT INTO users VALUES(?,?,?,?,?,?)")
 for(let i=1;i<=27;i++)add.run(i,'کاربر '+i,i===2?'fake@sms.meditoos.invalid':i+'@example.invalid','customer','secret','secret-salt')
 sql.exec("INSERT INTO sms_customer_phones VALUES(2,'09121234567');INSERT INTO customer_email_verified VALUES(3,'3@example.invalid',1),(4,'stale@example.invalid',1);INSERT INTO customer_google_identities VALUES(5,'5@example.invalid');INSERT INTO planning_team_members VALUES(2,'active'),(5,'pending'),(4,'revoked');INSERT INTO planning_daily_profiles VALUES(2,'workshop1');INSERT INTO planning_daily_roles VALUES(2,'workshop_lead');INSERT INTO planning_sales_staff VALUES(5);")
 const db={prepare(q){assert.match(q,/^SELECT /);assert.doesNotMatch(q,/password_hash|salt|subject/);const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)})});return wrap()}}
 return {sql,db}
}
test('all registered accounts including unverified and phone and Google; one per user, paged, searchable, no secrets',async()=>{
 const {sql,db}=fixture()
 let data=await listOwnerAccounts(db,{q:'',filter:'all',page:1})
 assert.equal(data.total,27);assert.equal(data.rows.length,25);assert.equal(data.rows[0].id,27);assert.equal(data.rows[0].staffState,null)
 assert.equal(data.rows.find(x=>x.id===3).emailVerified,true)
 assert.equal(data.rows.find(x=>x.id===4).emailVerified,false)
 assert.equal(data.rows.find(x=>x.id===5).googleLinked,true)
 assert.equal(data.rows.find(x=>x.id===5).staffRole,'sales_manager')
 const last=await listOwnerAccounts(db,{q:'',page:2});assert.equal(last.rows.length,2)
 const phone=await listOwnerAccounts(db,{q:'۰۹۱۲۱۲۳۴۵۶۷'})
 assert.equal((await listOwnerAccounts(db,{q:'+۹۸ ۹۱۲۱۲۳۴۵۶۷'})).total,1)
 assert.equal(phone.total,1);assert.equal(phone.rows[0].id,2);assert.equal(phone.rows[0].emailHint,null);assert.equal(phone.rows[0].mobileHint,'4567');assert.equal(phone.rows[0].staffRole,'workshop_lead')
 assert.equal((await listOwnerAccounts(db,{q:'5@example.invalid'})).total,1)
 assert.equal((await listOwnerAccounts(db,{q:"' OR 1=1 --"})).total,0)
 assert.deepEqual((await listOwnerAccounts(db,{q:'',filter:'pending'})).rows.map(x=>x.id),[5]);assert.deepEqual(await listOwnerAccounts(db,{q:'',filter:'pending',countOnly:true}),{total:1});
 assert.equal((await listOwnerAccounts(db,{filter:'staff'})).total,3);assert.equal((await listOwnerAccounts(db,{filter:'not_staff'})).total,24)
 assert.doesNotMatch(JSON.stringify(data),/secret|3@example.invalid|09121234567|stale@example.invalid/)
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM planning_team_members').get().n,3)
 sql.exec("UPDATE planning_team_members SET state='active' WHERE user_id=5")
 assert.deepEqual(await listOwnerAccounts(db,{q:'',filter:'pending',countOnly:true}),{total:0})
 sql.exec('DROP TABLE customer_google_identities;DROP TABLE planning_team_members')
 assert.equal((await listOwnerAccounts(db,{})).total,27);assert.deepEqual(await listOwnerAccounts(db,{filter:'pending',countOnly:true}),{total:0})
})
test('actual route checks owner and same origin before reading request or DB',async()=>{
 const source=read('../server/api/admin/users.post.js')
 const fn=Function('defineEventHandler','requireCatalogAdmin','getDB','readBody','listOwnerAccounts',source.replace(/^import .*$/gm,'').replace('export default','return'))
 let touched=false
 const handler=fn(x=>x,async(_,checkOrigin)=>{assert.equal(checkOrigin,true);throw {statusCode:403}},()=>{touched=true},()=>{touched=true},()=>{touched=true})
 await assert.rejects(handler({}),{statusCode:403});assert.equal(touched,false)
})
test('main panel has one distinct authorized production gateway and owner-only directory; compiles',async()=>{
 const dashboard=read('../pages/dashboard.vue')
 assert.equal((dashboard.match(/href="\/production"/g)||[]).length,1)
 assert.match(dashboard,/!demoMode&&account\?\.role==='admin'" class="production-gateway"/)
 assert.match(dashboard,/OwnerUserDirectory v-if="tab==='staff'&&!demoMode&&account\?\.role==='admin'"/)
 assert.equal((dashboard.match(/<OwnerUserDirectory\b/g)||[]).length,1)
 assert.doesNotMatch(dashboard,/<PlanningStaffManager\b/)
 assert.match(dashboard,/مشاهده همه کاربران و تعیین نقش/)
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc')
 const filename='OwnerUserDirectory.vue',source=read('../components/'+filename),{descriptor,errors}=parse(source,{filename});assert.deepEqual(errors,[])
 assert.doesNotMatch(source,/v-model="filter"/)
 assert.match(source,/filter:pendingOnly.value\?'pending':'all'/)
 assert.doesNotMatch(source,/همه حساب‌های ثبت‌شده|همه کاربران سایت را ببینید|به‌روزرسانی|لینک ثبت‌نام کارگاه‌ها|کپی لینک ثبت‌نام|directory-register/)
 assert.match(source,/جستجوی حساب/)
 assert.match(source,/v-for="r in rows"/)
 assert.match(source,/تغییر نقش/)
 const script=compileScript(descriptor,{id:'directory'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'directory',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
})

test('enrollment notification links owner to pending requests; keeps production membership authorization unchanged',async()=>{
 const dashboard=read('../pages/dashboard.vue'),layout=read('../layouts/production.vue'),notice=read('../components/OwnerEnrollmentNotice.vue'),registration=read('../pages/workshop-registration.vue')
 assert.match(dashboard,/OwnerEnrollmentNotice v-if="!demoMode&&account\?\.role==='admin'"/)
 assert.match(layout,/OwnerEnrollmentNotice v-if="scope.admin&&!legacyApp"/)
 assert.match(notice,/tab=staff&amp;pending=1/)
 assert.match(notice,/filter:'pending',countOnly:true/)
 assert.match(notice,/interval:60000,scopes:\['accounts'\]/)
 assert.match(registration,/value="office">اداری/)
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc')
 const filename='OwnerEnrollmentNotice.vue',{descriptor,errors}=parse(notice,{filename});assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'enrollment-notice'})
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'enrollment-notice',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
})
