import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {normalizeProfile,normalizeProfileEmail,getProfile,saveProfile,issueProfileEmail,markProfileEmailSent,finishProfileEmail} from '../server/utils/customer-profile-core.mjs'
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.exec("INSERT INTO users VALUES (1,'کاربر مدیتوس','a@sms.meditoos.invalid','!','!','customer'),(2,'other','other@sms.meditoos.invalid','!','!','customer'),(3,'existing','existing@example.test','!','!','customer'),(4,'manager','manager@example.test','!','!','admin'); INSERT INTO sms_customer_phones VALUES ('09120000123',1),('09120000124',2)")
 const db={prepare(q){
  const stmt=sql.prepare(q)
  const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)}),exec:()=>stmt.columns().length?{results:stmt.all(...v)}:{meta:stmt.run(...v)}})
  return wrap()
 },async batch(statements){sql.exec('BEGIN');try{const r=statements.map(x=>x.exec());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}}
 const user=id=>sql.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(id)
 return {sql,db,user}
}
test('profile fields normalize Iranian postal digits and stay private per signed user',async()=>{
 const x=fixture(),p={name:' نام نمونه ',province:'تهران',city:'تهران',address:'خیابان نمونه',postalCode:'۱۲۳۴۵-۶۷۸۹۰'}
 const saved=await saveProfile(x.db,x.user(1),{...p,userId:2,role:'admin',email:'fake@example.test'})
 assert.deepEqual(saved,{name:'نام نمونه',province:'تهران',city:'تهران',address:'خیابان نمونه',postalCode:'1234567890',email:null,emailVerified:false})
 const other=await getProfile(x.db,x.user(2));assert.equal(other.address,'');assert.equal(other.name,'other')
 assert.equal(x.user(1).role,'customer');assert.equal(x.user(1).email,'a@sms.meditoos.invalid')
 await assert.rejects(saveProfile(x.db,x.user(4),p),{statusCode:401})
 await assert.rejects(getProfile(x.db,null),{statusCode:401})
 assert.throws(()=>normalizeProfile({...p,postalCode:'۱۲۳'}),{statusCode:400})
 assert.equal(normalizeProfile({...p,postalCode:''}).postalCode,'')
 assert.equal(normalizeProfileEmail(' Test@Example.TEST '),'test@example.test');assert.throws(()=>normalizeProfileEmail('a@sms.meditoos.invalid'),{statusCode:400})
})
test('new email is owned before replacing synthetic identity; no replay, no cross-user and no conflicts',async()=>{
 const x=fixture(),u=x.user(1)
 for(const email of ['existing@example.test','manager@example.test','EXISTING@example.test'.toLowerCase()])await assert.rejects(issueProfileEmail(x.db,u,email,{time:100}),{statusCode:409})
 const a=await issueProfileEmail(x.db,u,'new@example.test',{time:100})
 assert.match(a.token,/^[a-f0-9]{64}$/);assert.notEqual(a.token,a.digest)
 assert.equal(x.user(1).email,u.email)
 assert.equal(x.sql.prepare('SELECT digest FROM customer_profile_email_challenges').get().digest,a.digest)
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:101}),{statusCode:400})
 await markProfileEmailSent(x.db,u,a.digest,true)
 await assert.rejects(finishProfileEmail(x.db,x.user(2),a.token,{time:101}),{statusCode:400})
 await assert.rejects(finishProfileEmail(x.db,u,'0'.repeat(64),{time:101}),{statusCode:400})
 const [one,two]=await Promise.allSettled([finishProfileEmail(x.db,u,a.token,{time:101}),finishProfileEmail(x.db,u,a.token,{time:101})])
 assert.equal([one,two].filter(r=>r.status==='fulfilled').length,1)
 assert.equal(x.user(1).email,'new@example.test')
 assert.equal(x.sql.prepare('SELECT email FROM customer_email_verified WHERE user_id=1').get().email,'new@example.test')
 assert.equal(x.sql.prepare('SELECT user_id FROM sms_customer_phones WHERE mobile=?').get('09120000123').user_id,1)
 assert.equal(x.sql.prepare('SELECT password_hash FROM users WHERE id=1').get().password_hash,'!')
 assert.equal((await getProfile(x.db,x.user(1))).emailVerified,true)
 await assert.rejects(issueProfileEmail(x.db,x.user(1),'another@example.test',{time:200}),{statusCode:409})
})
test('email challenge expires, resending replaces token, and conflict after issue cannot overwrite',async()=>{
 const x=fixture(),u=x.user(1)
 const a=await issueProfileEmail(x.db,u,'new@example.test',{time:100});await markProfileEmailSent(x.db,u,a.digest,true)
 await assert.rejects(issueProfileEmail(x.db,u,'new@example.test',{time:101}),{statusCode:429})
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:1000}),{statusCode:400})
 const b=await issueProfileEmail(x.db,u,'new@example.test',{time:1001});await markProfileEmailSent(x.db,u,b.digest,true)
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:1002}),{statusCode:400})
 x.sql.exec("INSERT INTO users VALUES(5,'someone','new@example.test','!','!','customer')")
 await assert.rejects(finishProfileEmail(x.db,u,b.token,{time:1002}),{statusCode:400})
 assert.equal(x.user(1).email,u.email);assert.equal(x.user(5).email,'new@example.test')
 assert.equal(x.sql.prepare('SELECT count(*) n FROM customer_email_verified').get().n,0)
})
test('profile page compiles, private API derives actor from session and shares email quotas',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const page=read('../pages/customer-profile.vue'),{descriptor,errors}=parse(page)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'customer-profile.vue',id:'profile'}).errors,[])
 assert.match(page,/تکمیل حساب/);assert.match(page,/نشانی کامل/);assert.match(page,/کد پستی/);assert.match(page,/ارسال کد تأیید ایمیل/)
 const api=read('../server/utils/customer-profile-event.js'),mail=read('../server/utils/customer-email-pilot.js')
 assert.match(api,/await currentUser\(event\)/);assert.match(api,/emailPrivate\(event\)/);assert.match(api,/getHeader\(event,'origin'\)/)
 assert.match(mail,/quota\(db,'public-resend',70,86400\)/);assert.match(mail,/markProfileEmailSent\(db,user,h,true\)/)
 assert.match(read('../components/Storefront.vue'),/href="\/customer-profile">تکمیل حساب/)
})
