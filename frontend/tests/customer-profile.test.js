import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {emailCodeHtml,emailCodeDigest} from '../server/utils/email-otp.mjs'
import {DatabaseSync} from 'node:sqlite'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {createSSRApp,compile} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {prepareProfileDraft,confirmedProfileSave} from '../utils/customer-profile-draft.mjs'
import {normalizeProfile,normalizeLocation,normalizeProfileEmail,getProfile,saveProfile,issueProfileEmail,markProfileEmailSent,finishProfileEmail} from '../server/utils/customer-profile-core.mjs'
function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.exec(readFileSync(new URL('../../backend/migrations/customer-email-pilot.sql',import.meta.url),'utf8'))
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
 assert.deepEqual(saved,{name:'نام نمونه',province:'تهران',city:'تهران',address:'خیابان نمونه',postalCode:'1234567890',latitude:null,longitude:null,email:null,mobile:'09120000123',emailVerified:false,hasPassword:false,canChangeEmail:false})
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
 assert.equal((await getProfile(x.db,x.user(1))).hasPassword,false)
 x.sql.prepare('UPDATE users SET password_hash=? WHERE id=1').run('scrypt-v1:'+ 'ab'.repeat(32))
 assert.equal((await getProfile(x.db,x.user(1))).hasPassword,true)
 await assert.rejects(issueProfileEmail(x.db,x.user(1),'another@example.test',{time:200}),{statusCode:403})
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
 const wrapper=read('../pages/customer-profile.vue'),page=read('../components/CustomerProfile.vue'),{descriptor,errors}=parse(page)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'customer-profile.vue',id:'profile'}).errors,[])
 assert.match(page,/تکمیل حساب/);assert.match(page,/نشانی کامل/);assert.match(page,/کد پستی/);assert.match(page,/ارسال کد تأیید ایمیل/);assert.match(page,/کد ۶ رقمی ایمیل/);assert.match(page,/چسباندن کد/);assert.match(page,/navigator\.clipboard\.readText/);assert.match(page,/inputmode="numeric" autocomplete="one-time-code"/);assert.match(page,/v-if="profile.emailVerified&&!changing"/);assert.match(page,/\/api\/customer-email\/start/);assert.match(page,/\/api\/customer-email\/finish/);assert.match(page,/ساخت رمز عبور/)
 const api=read('../server/utils/customer-profile-event.js'),mail=read('../server/utils/customer-email-pilot.js')
 assert.match(api,/await currentUser\(event\)/);assert.match(api,/emailPrivate\(event\)/);assert.match(api,/getHeader\(event,'origin'\)/)
 assert.match(mail,/quota\(db,'public-resend',70,86400\)/);assert.match(mail,/markProfileEmailSent\(db,user,h,true,version\)/)
 assert.match(wrapper,/<Storefront view="customer-profile"/)
 const store=read('../components/Storefront.vue'),details=read('../components/CustomerAccountDetails.vue')
 assert.match(store,/CustomerProfile v-if="user\?\.role==='customer'"/);assert.match(store,/<header v-if="!workshopLogin&&!panelMode">/);assert.match(store,/<footer v-if="!panelMode">/)
 assert.match(store,/CustomerAccountDetails v-if="user.role==='customer'"/);assert.match(details,/onMounted\(load\)/);assert.match(details,/href="\/customer-profile">تکمیل حساب/);assert.match(details,/profile.mobile/);assert.match(details,/profile.emailVerified/);assert.doesNotMatch(details,/password_hash|sms\.meditoos\.invalid/)
 assert.match(page,/server:false/);assert.match(page,/emit\('session-ended'\)/)
})

test('authenticated profile email uses existing transport, returns no code, and failed send cannot redeem',async()=>{
 const x=fixture(),sent=[]
 let reject=false
 const source=readFileSync(new URL('../server/utils/customer-email-pilot.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const createError=e=>Object.assign(new Error(e.message||e.statusMessage),e)
 const headers=(e,k)=>k==='origin'?(e.origin||'https://meditoos.ir'):k==='content-type'?'application/json':'192.0.2.1'
 const exported=Function('createHash','randomBytes','getDB','currentUser','createError','setHeader','getHeader','resendPilotSender','normalizeProfileEmail','issueProfileEmail','markProfileEmailSent','finishProfileEmail','emailCodeHtml',source+';return {beginProfileEmail,completeProfileEmail}')(
  createHash,randomBytes,()=>x.db,e=>e.user,createError,()=>{},headers,()=>({send:async m=>{if(reject)throw Object.assign(Error('PRIVATE'),{deliveryDiagnostic:{category:'provider_authorization',httpStatus:403,providerCode:'domain_not_verified'}});sent.push(m)}}),normalizeProfileEmail,issueProfileEmail,markProfileEmailSent,finishProfileEmail,emailCodeHtml)
 const event={user:x.user(1),context:{cloudflare:{env:{MEDITOOS_CUSTOMER_EMAIL_ENABLED:'1',MEDITOOS_CUSTOMER_EMAIL_PUBLIC_ENABLED:'1',MEDITOOS_CUSTOMER_EMAIL_PROVIDER:'resend',RESEND_FROM:'noreply@account.meditoos.ir',SMSIR_OTP_PEPPER:'de'.repeat(32)}}}}
 await assert.rejects(exported.beginProfileEmail({...event,origin:'https://other.invalid'},{email:'new@example.test'}),{statusCode:403})
 await assert.rejects(exported.beginProfileEmail({...event,user:null},{email:'new@example.test'}),{statusCode:401})
 reject=true;await assert.rejects(exported.beginProfileEmail(event,{email:'new@example.test'}),{statusCode:503})
 assert.equal(x.sql.prepare('SELECT count(*) n FROM customer_profile_email_codes').get().n,0)
 const failed=x.sql.prepare("SELECT purpose,provider,category,http_status,provider_code,hits FROM customer_email_delivery_diagnostics").get()
 assert.deepEqual({...failed},{purpose:'profile',provider:'resend',category:'provider_authorization',http_status:403,provider_code:'domain_not_verified',hits:1})
 reject=false;assert.deepEqual(await exported.beginProfileEmail(event,{email:'new@example.test'}),{ok:true})
 assert.equal(sent.length,1);assert.equal(sent[0].to,'new@example.test')
 assert.equal(x.sql.prepare("SELECT hits FROM customer_email_delivery_diagnostics WHERE category='accepted'").get().hits,1)
 assert.equal(x.user(1).email,event.user.email)
 const token=sent[0].text.match(/\n\n([0-9]{6})\n\n/)[1]
 const done=await exported.completeProfileEmail(event,{token})
 assert.equal(done.emailVerified,true);assert.equal(done.email,'new@example.test')
 assert(!JSON.stringify(done).includes(token))
})

test('changing actual email requires fresh current password proof, new code, current session, and no Google link',async()=>{
 const x=fixture(),u=x.user(3),credential={hash:'scrypt-v1:'+'ab'.repeat(32),salt:'s'}
 const session='a'.repeat(64),other='b'.repeat(64)
 x.sql.prepare('UPDATE users SET password_hash=?,salt=? WHERE id=3').run(credential.hash,credential.salt)
 x.sql.prepare("INSERT INTO sessions VALUES (?,3,'9999-12-31'),(?,3,'9999-12-31')").run(session,other)
 assert.equal((await getProfile(x.db,u)).canChangeEmail,true)
 await assert.rejects(issueProfileEmail(x.db,u,'changed@example.test',{time:100}),{statusCode:403})
 await assert.rejects(issueProfileEmail(x.db,u,'changed@example.test',{time:100,credential:{...credential,hash:'wrong'}}),{statusCode:409})
 const a=await issueProfileEmail(x.db,u,'changed@example.test',{time:100,credential});await markProfileEmailSent(x.db,u,a.digest,true)
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:101,sessionToken:session}),{statusCode:403})
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:101,credential,sessionToken:'c'.repeat(64)}),{statusCode:400})
 x.sql.prepare('UPDATE users SET password_hash=? WHERE id=3').run('changed')
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:101,credential,sessionToken:session}),{statusCode:400})
 x.sql.prepare('UPDATE users SET password_hash=? WHERE id=3').run(credential.hash)
 x.sql.prepare('INSERT INTO customer_google_identities(subject,user_id,email) VALUES(?,?,?)').run('google_test',3,u.email)
 assert.equal((await getProfile(x.db,u)).canChangeEmail,false)
 await assert.rejects(finishProfileEmail(x.db,u,a.token,{time:101,credential,sessionToken:session}),{statusCode:400})
 x.sql.prepare('DELETE FROM customer_google_identities WHERE user_id=3').run()
 const result=await finishProfileEmail(x.db,u,a.token,{time:101,credential,sessionToken:session})
 assert.equal(result.email,'changed@example.test');assert.equal(result.emailVerified,true)
 assert.equal(x.user(3).id,3);assert.equal(x.user(3).role,'customer')
 assert.deepEqual(x.sql.prepare('SELECT token FROM sessions WHERE user_id=3').all().map(r=>r.token),[session])
 assert.equal(x.sql.prepare('SELECT password_hash FROM users WHERE id=3').get().password_hash,credential.hash)
})

test('email change endpoint rechecks password both times, shares quotas, and sends only new address proof',async()=>{
 const x=fixture(),u=x.user(3),sent=[],currentSession='a'.repeat(64),hash='scrypt-v1:'+'ab'.repeat(32)
 x.sql.prepare('UPDATE users SET password_hash=?,salt=? WHERE id=3').run(hash,'salt')
 x.sql.prepare("INSERT INTO sessions VALUES (?,3,'9999-12-31')").run(currentSession)
 const source=readFileSync(new URL('../server/utils/customer-email-pilot.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const createError=e=>Object.assign(new Error(e.message||e.statusMessage),e)
 const headers=(e,k)=>k==='origin'?'https://meditoos.ir':k==='content-type'?'application/json':'192.0.2.1'
 const exported=Function('createHash','randomBytes','getDB','currentUser','createError','setHeader','getHeader','getCookie','verifyPassword','resendPilotSender','normalizeProfileEmail','issueProfileEmail','markProfileEmailSent','finishProfileEmail','emailCodeHtml',source+';return {beginProfileEmail,completeProfileEmail}')(
  createHash,randomBytes,()=>x.db,e=>e.user,createError,()=>{},headers,()=>currentSession,async(p,s,h)=>p==='current-password'&&s==='salt'&&h===hash,()=>({send:async m=>sent.push(m)}),normalizeProfileEmail,issueProfileEmail,markProfileEmailSent,finishProfileEmail,emailCodeHtml)
 const event={user:u,context:{cloudflare:{env:{MEDITOOS_CUSTOMER_EMAIL_ENABLED:'1',MEDITOOS_CUSTOMER_EMAIL_PUBLIC_ENABLED:'1',MEDITOOS_CUSTOMER_EMAIL_PROVIDER:'resend',RESEND_FROM:'noreply@account.meditoos.ir',SMSIR_OTP_PEPPER:'de'.repeat(32)}}}}
 await assert.rejects(exported.beginProfileEmail(event,{email:'changed@example.test',currentPassword:'wrong'}),{statusCode:403})
 assert.equal(sent.length,0)
 await exported.beginProfileEmail(event,{email:'changed@example.test',currentPassword:'current-password'})
 assert.equal(sent.length,1);assert.equal(sent[0].to,'changed@example.test');assert(!sent[0].text.includes('current-password'))
 const token=sent[0].text.match(/\n\n([0-9]{6})\n\n/)[1]
 await assert.rejects(exported.completeProfileEmail(event,{token,currentPassword:'wrong'}),{statusCode:403})
 assert.equal(x.user(3).email,u.email)
 const result=await exported.completeProfileEmail(event,{token,currentPassword:'current-password'})
 assert.equal(result.email,'changed@example.test');assert.equal(result.emailVerified,true)
})

test('optional delivery point is validated and isolated by session; old clients preserve it and explicit clear leaves text address',async()=>{
 const x=fixture(),body={name:'نمونه آزمایشی',province:'نمونه',city:'نمونه',address:'نشانی آزمایشی',postalCode:'1234567890'}
 const bad=[{latitude:91,longitude:10},{latitude:10,longitude:181},{latitude:NaN,longitude:0},{latitude:Infinity,longitude:0},{latitude:'3',longitude:4},{latitude:null,longitude:4},{latitude:2},{longitude:3},{latitude:false,longitude:0}]
 for(const point of bad){assert.throws(()=>normalizeLocation(point),{statusCode:400});await assert.rejects(saveProfile(x.db,x.user(1),{...body,...point}),{statusCode:400})}
 assert.deepEqual(normalizeLocation({latitude:-90,longitude:180}),{latitude:-90,longitude:180})
 let result=await saveProfile(x.db,x.user(1),{...body,userId:2,latitude:0,longitude:12.12345671})
 assert.equal(result.latitude,0);assert.equal(result.longitude,12.123457)
 assert.equal((await getProfile(x.db,x.user(2))).latitude,null)
 assert.equal((await getProfile(x.db,x.user(2))).longitude,null)
 assert.equal(x.sql.prepare('SELECT count(*) n FROM customer_profile_location').get().n,1)
 await assert.rejects(saveProfile(x.db,x.user(4),{...body,latitude:1,longitude:2}),{statusCode:401})
 await assert.rejects(saveProfile(x.db,null,{...body,latitude:1,longitude:2}),{statusCode:401})
 assert.equal((await saveProfile(x.db,x.user(1),body)).longitude,12.123457)
 result=await saveProfile(x.db,x.user(1),{...body,latitude:null,longitude:null})
 assert.equal(result.latitude,null);assert.equal(result.longitude,null);assert.equal(result.address,body.address)
 assert.equal(x.sql.prepare('SELECT count(*) n FROM customer_profile_location').get().n,0)
})
test('Leaflet picker is lazy, user initiated and confirmation-only; map and profile compile',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const map=read('../components/CustomerAddressMap.vue'),profile=read('../components/CustomerProfile.vue')
 const {descriptor,errors}=parse(map);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'CustomerAddressMap.vue',id:'map'}).errors,[])
 assert.match(map,/async function openMap\(\)/);assert.match(map,/import\('leaflet'\)/);assert.doesNotMatch(map,/onMounted|watchPosition|localStorage|fetch\(/)
 assert.equal((map.match(/getCurrentPosition\(/g)||[]).length,1)
 assert.match(map,/function locate\(\)\{/);assert.match(map,/addAddressGpsControl\(L,map,locate\)/);assert.match(map,/@click="confirm"/);assert.match(map,/emit\('select',candidate.value\);closeMap\(\)/)
 assert.match(map,/https:\/\/tile\.openstreetmap\.org\//);assert.match(map,/openstreetmap\.org\/copyright/);assert.match(map,/referrerPolicy:'strict-origin-when-cross-origin'/)
 assert.match(map,/height:clamp\(180px,32vh,255px\)/);assert.match(map,/background:transparent/);assert.match(map,/max-width:100%/);assert.match(map,/حذف موقعیت/);assert.match(map,/نشانی نوشتاری/)
 assert.match(profile,/<CustomerAddressMap/);assert.match(profile,/@select="setLocation"/);assert.match(profile,/latitude:null,longitude:null/);assert.match(profile,/server:false/)
})

test('short profile codes replace outstanding legacy on resend, use scoped HMAC and cap failed attempts',async()=>{
 const x=fixture(),u=x.user(1),pepper='ac'.repeat(32)
 const legacy=await issueProfileEmail(x.db,u,'new@example.test',{time:100});await markProfileEmailSent(x.db,u,legacy.digest,true)
 await assert.rejects(issueProfileEmail(x.db,u,'new@example.test',{time:101,pepper}),{statusCode:429})
 const next=await issueProfileEmail(x.db,u,'new@example.test',{time:161,pepper});assert.equal(next.version,2);assert.match(next.token,/^[0-9]{6}$/)
 const row=x.sql.prepare('SELECT * FROM customer_profile_email_codes').get()
 assert.equal(row.digest,emailCodeDigest(pepper,'profile',1,'new@example.test',row.challenge_id,next.token,u.email))
 assert.notEqual(row.digest,createHash('sha256').update(next.token).digest('hex'))
 await assert.rejects(finishProfileEmail(x.db,u,legacy.token,{time:162,pepper}),{statusCode:400})
 await assert.rejects(finishProfileEmail(x.db,u,next.token,{time:162,pepper}),{statusCode:400})
 await markProfileEmailSent(x.db,u,next.digest,true,2)
 const wrong=next.token==='000000'?'000001':'000000'
 for(let i=0;i<5;i++)await assert.rejects(finishProfileEmail(x.db,u,wrong,{time:162,pepper}),{statusCode:400})
 assert.equal(x.sql.prepare('SELECT attempts FROM customer_profile_email_codes').get().attempts,5)
 await assert.rejects(finishProfileEmail(x.db,u,next.token,{time:162,pepper}),{statusCode:400})
 const final=await issueProfileEmail(x.db,u,'new@example.test',{time:222,pepper});await markProfileEmailSent(x.db,u,final.digest,true,2)
 const arabic=final.token.replace(/[0-9]/g,n=>'٠١٢٣٤٥٦٧٨٩'[+n])
 const result=await finishProfileEmail(x.db,u,arabic,{time:223,pepper})
 assert.equal(result.email,'new@example.test');assert.equal(result.emailVerified,true)
 await assert.rejects(finishProfileEmail(x.db,u,final.token,{time:223,pepper}),{statusCode:400})
})

test('Leaflet native GPS control is accessible, bounded, and calls locate only on explicit click',async()=>{
 const {addAddressGpsControl}=await import('../shared/address-gps-control.mjs')
 let button,cb,removed=false,clickStopped=false,calls=0
 const map={}
 const L={
  control(opts){assert.deepEqual(opts,{position:'topright'});return {addTo(target){assert.equal(target,map);this.onAdd()},remove(){this.onRemove();removed=true}}},
  DomUtil:{create(tag,cls){const node={tag,cls,attrs:{},setAttribute(k,v){this.attrs[k]=v}};if(tag==='button')button=node;return node}},
  DomEvent:{stop(){clickStopped=true},disableClickPropagation(){},disableScrollPropagation(){},on(el,event,fn){assert.equal(event,'click');cb=fn},off(el,event,fn){assert.equal(fn,cb);cb=null}}
 }
 const gps=addAddressGpsControl(L,map,()=>calls++)
 assert.equal(calls,0);assert.equal(button.type,'button');assert.match(button.attrs['aria-label'],/GPS/)
 gps.update(false,true);cb({});assert.equal(calls,0);assert.equal(button.attrs['aria-busy'],'true')
 gps.update(false,false);cb({});assert.equal(calls,1);assert.equal(clickStopped,true)
 gps.update(true,false);cb({});assert.equal(calls,1)
 gps.remove();assert.equal(removed,true);assert.equal(cb,null)
})

test('password setup and change are optional, have explicit matching inputs, and never block profile save',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const page=read('../components/CustomerProfile.vue'),details=read('../components/CustomerAccountDetails.vue'),email=read('../pages/email-access.vue')
 assert.match(page,/تنظیم \/ تغییر رمز عبور/);assert.doesNotMatch(page,/تنظیم \/ تغییر رمز عبور \(اختیاری\)/);assert.match(page,/هنوز رمز عبور تنظیم نشده است/)
 assert.match(page,/این کار برای ذخیره اطلاعات حساب اجباری نیست/)
 assert.match(page,/v-if="profile.mobile" class="password-optional-note"/)
 assert.match(details,/رمز عبور اختیاری است/);assert.match(details,/تنظیم \/ تغییر رمز عبور/);assert.doesNotMatch(details,/تنظیم \/ تغییر رمز عبور \(اختیاری\)/)
 assert.match(page,/رمز عبور جدید \(حداقل ۹ کاراکتر\)<input v-model="newPassword"/)
 assert.match(page,/تکرار رمز عبور جدید<input v-model="repeatPassword"/)
 assert.match(page,/newPassword.value!==repeatPassword.value/);assert.match(page,/confirmPassword:repeatPassword.value/)
 assert.match(email,/confirmPassword:purpose.value==='reset'\?repeat.value:undefined/)
 const save=page.slice(page.indexOf('async function run(action)'),page.indexOf('function setLocation'))
 assert.doesNotMatch(save,/newPassword|repeatPassword|passwordStage/)
})

test('gradual profile saves preserve existing name/address/map if omitted and accept no-op save',async()=>{
 const x=fixture(),u=x.user(1)
 const first=await saveProfile(x.db,u,{name:'نام نمونه',province:'تهران',city:'تهران',address:'خیابان نمونه',postalCode:'۱۲۳۴۵۶۷۸۹۰',latitude:35.7,longitude:51.4})
 const second=await saveProfile(x.db,u,{name:'',city:'ری'})
 assert.equal(second.name,first.name);assert.equal(second.address,first.address);assert.equal(second.postalCode,first.postalCode);assert.equal(second.latitude,first.latitude);assert.equal(second.longitude,first.longitude);assert.equal(second.city,'ری')
 const third=await saveProfile(x.db,u,{name:'',city:'ری'})
 assert.deepEqual(third,second)
 const newcomer=await saveProfile(x.db,x.user(2),{name:'',province:'تهران'})
 assert.equal(newcomer.name,'other');assert.equal(newcomer.province,'تهران')
 await assert.rejects(saveProfile(x.db,u,{name:'ن'}),{statusCode:400})
})
test('actual authenticated save handler and UI save action report immediate progress, persisted success, invalid input and failed network',async()=>{
 const x=fixture()
 const source=readFileSync(new URL('../server/utils/customer-profile-event.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const createError=e=>Object.assign(Error(e.message),e)
 const headers=(event,name)=>name==='origin'?event.origin||'https://meditoos.ir':name==='content-type'?'application/json':''
 const write=Function('getDB','currentUser','saveProfile','emailPrivate','getHeader','readRawBody','createError',source+';return writeCustomerProfile')(()=>x.db,e=>e.user,saveProfile,()=>{},headers,async e=>new TextEncoder().encode(JSON.stringify(e.body)),createError)
 const user={...x.user(3),planningRole:'planning_manager'}
 const event={user,body:{action:'save',name:'نام جدید',province:'تهران'}}
 await assert.rejects(write({...event,user:x.user(4)}),{statusCode:401})
 await assert.rejects(write({...event,origin:'https://other.invalid'}),{statusCode:403})
 const page=readFileSync(new URL('../components/CustomerProfile.vue',import.meta.url),'utf8')
 const script=page.slice(page.indexOf('async function saveDetails()'),page.indexOf('async function run(action)'))
 const ref=value=>({value}),fields={name:'',province:'تهران',city:'ری',address:'نشانی نمونه',postalCode:'۱۲۳۴۵۶۷۸۹۰',latitude:35.7,longitude:51.4}
 const busy=ref(false),saving=ref(false),saveMessage=ref(''),saveProblem=ref(false),profile=ref(await getProfile(x.db,user))
 let requests=0,release,mode='success'
 const fetch=async(path,opt)=>{
  requests++;assert.equal(path,'/api/customer-profile');assert.equal(opt.retry,0);assert.equal(opt.timeout,25000)
  if(mode==='failure')throw Error('offline')
  if(mode==='unconfirmed')return {name:'other'}
  await new Promise(resolve=>{release=resolve})
  return write({user,body:opt.body})
 }
 const save=Function('fields','busy','saving','saveMessage','saveProblem','profile','prepareProfileDraft','confirmedProfileSave','$fetch',script+';return saveDetails')(fields,busy,saving,saveMessage,saveProblem,profile,prepareProfileDraft,confirmedProfileSave,fetch)
 assert.match(page,/form novalidate @submit.prevent="saveDetails"/);assert.match(page,/type="submit" :disabled="busy" :aria-busy="saving"/);assert.match(page,/v-if="saveMessage" class="save-feedback"/)
 fields.postalCode='۱۲۳';await save();assert.equal(requests,0);assert(saveProblem.value);assert.match(saveMessage.value,/ده رقم/)
 fields.postalCode='۱۲۳۴۵۶۷۸۹۰';const pending=save();assert.equal(saving.value,true);assert.match(saveMessage.value,/در حال ذخیره/);release();await pending
 assert.equal(saving.value,false);assert.equal(busy.value,false);assert.equal(saveProblem.value,false);assert.match(saveMessage.value,/با موفقیت ذخیره/)
 const saved=await getProfile(x.db,user);assert.equal(saved.address,'نشانی نمونه');assert.equal(saved.name,'existing');assert.equal(saved.postalCode,'1234567890');assert.equal(saved.latitude,35.7)
 fields.address='تغییر ذخیره‌نشده';mode='failure';await save();assert.equal(saving.value,false);assert(saveProblem.value);assert.match(saveMessage.value,/تأیید نشد/);assert.equal(fields.address,'تغییر ذخیره‌نشده')
 mode='unconfirmed';await save();assert(saveProblem.value);assert.equal(fields.address,'تغییر ذخیره‌نشده')
 assert.equal((await getProfile(x.db,user)).address,'نشانی نمونه')
})

test('verified-email account password card really renders fields in browser markup, including passwordless case',async()=>{
 const x=fixture(),profilePage=readFileSync(new URL('../components/CustomerProfile.vue',import.meta.url),'utf8'),details=readFileSync(new URL('../components/CustomerAccountDetails.vue',import.meta.url),'utf8')
 // A bare HTML <template> is inert in the browser; this was why the heading appeared with an empty body.
 const start=profilePage.indexOf('<section v-if="profile.emailVerified&&!changing" id="password-settings">'),end=profilePage.indexOf('</section>',start)
 assert(start>=0&&end>start)
 const section=profilePage.slice(start,end+'</section>'.length)
 assert.doesNotMatch(section,/<template\s*>/)
 for(const hasPassword of [false,true]){
  const render=compile(section),app=createSSRApp({data:()=>({profile:{emailVerified:true,hasPassword},changing:false,passwordStage:'',newPassword:'',repeatPassword:'',passwordToken:'',passwordBusy:false,busy:false,passwordMessage:'',passwordProblem:false}),methods:{managePassword(){},pasteCode(){},clearPassword(){}},render})
  const html=await renderToString(app)
  assert.match(html,/تنظیم \/ تغییر رمز عبور/)
  assert.match(html,/رمز عبور جدید/)
  assert.match(html,/تکرار رمز عبور جدید/)
  assert.match(html,/ارسال کد تأیید ایمیل/)
  assert.equal((html.match(/type="password"/g)||[]).length,2)
  assert.doesNotMatch(html,/<template(?:\s|>)/)
 }
 const hidden=await renderToString(createSSRApp({data:()=>({profile:{emailVerified:false,hasPassword:false},changing:false}),render:compile(section)}))
 assert.doesNotMatch(hidden,/type="password"|ارسال کد تأیید ایمیل/)
 assert.match(details,/v-if="profile\?\.emailVerified" class="page-link" href="\/customer-profile#password-settings"/)
 assert.match(profilePage,/route.hash==='#password-settings'/)
 assert.match(profilePage,/getElementById\('password-settings'\)\?\.scrollIntoView/)
})
test('actual optional password form starts email proof only on explicit valid input and submits matching passwords',async()=>{
 const source=readFileSync(new URL('../components/CustomerProfile.vue',import.meta.url),'utf8'),script=source.slice(source.indexOf('function clearPassword()'),source.indexOf('onBeforeUnmount('))
 const ref=value=>({value})
 for(const hasPassword of [false,true]){
  const profile=ref({emailVerified:true,email:'own@example.test',hasPassword}),busy=ref(false),passwordBusy=ref(false),passwordStage=ref(''),passwordToken=ref(''),newPassword=ref(''),repeatPassword=ref(''),passwordMessage=ref(''),passwordProblem=ref(false),calls=[],events=[]
  const manage=Function('profile','busy','passwordBusy','passwordStage','passwordToken','newPassword','repeatPassword','passwordMessage','passwordProblem','$fetch','emit',script+';return managePassword')(profile,busy,passwordBusy,passwordStage,passwordToken,newPassword,repeatPassword,passwordMessage,passwordProblem,async(path,options)=>{calls.push({path,body:options.body});return {ok:true}},name=>events.push(name))
  await manage('send');assert.equal(calls.length,0);assert(passwordProblem.value)
  newPassword.value='12345678';repeatPassword.value=newPassword.value
  await manage('send');assert.equal(calls.length,0);assert.match(passwordMessage.value,/۹ تا ۱۲۸/)
  newPassword.value='test-1234';repeatPassword.value='wrong'
  await manage('send');assert.equal(calls.length,0);assert.match(passwordMessage.value,/یکسان نیست/)
  repeatPassword.value=newPassword.value
  await manage('send');assert.equal(calls.length,1);assert.deepEqual(calls[0],{path:'/api/customer-email/start',body:{purpose:'reset',email:'own@example.test'}});assert.equal(passwordStage.value,'code')
  await manage('finish');assert.equal(calls.length,1);assert.match(passwordMessage.value,/کد تأیید/)
  passwordToken.value='۱۲۳۴۵۶';await manage('finish');assert.equal(calls.length,2)
  assert.deepEqual(calls[1],{path:'/api/customer-email/finish',body:{purpose:'reset',token:'۱۲۳۴۵۶',email:'own@example.test',password:'test-1234',confirmPassword:'test-1234'}})
  assert.deepEqual(events,['session-ended']);assert.equal(newPassword.value,'');assert.equal(repeatPassword.value,'');assert.equal(passwordStage.value,'done')
 }
})
