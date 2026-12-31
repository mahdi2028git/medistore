import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,exportJWK,SignJWT,createLocalJWKSet} from 'jose'
import {googleConfig,challenge,authorizationUrl,validChallenge,identityFromToken,exchange,accountForGoogle,destination,callback,googlePrefill,GoogleLoginError} from '../server/utils/customer-google.js'
const client='12345-test.apps.googleusercontent.com'
const config={client,secret:'synthetic-secret'}
test('Google disabled by default, requires actual complete config and safe redirect',()=>{
 assert.equal(googleConfig({}),null)
 assert.equal(googleConfig({MEDITOOS_GOOGLE_ENABLED:'1',MEDITOOS_GOOGLE_CLIENT_ID:'wrong',MEDITOOS_GOOGLE_CLIENT_SECRET:'synthetic-secret'}),null)
 assert.deepEqual(googleConfig({MEDITOOS_GOOGLE_ENABLED:'1',MEDITOOS_GOOGLE_CLIENT_ID:client,MEDITOOS_GOOGLE_CLIENT_SECRET:'synthetic-secret'}),config)
 assert.equal(destination('https://evil.test'), 'account')
 const now=1000000,record=challenge('orders',now),u=new URL(authorizationUrl(config,record))
 assert.equal(u.origin,'https://accounts.google.com');assert.equal(u.searchParams.get('redirect_uri'),callback)
 assert.equal(u.searchParams.get('scope'),'openid email profile');assert.equal(u.searchParams.get('code_challenge_method'),'S256')
 assert.notEqual(u.searchParams.get('code_challenge'),record.verifier);assert.equal(u.searchParams.get('nonce'),record.nonce)
 assert.equal(validChallenge(record,record.state,now+1),true)
 assert.equal(validChallenge(record,challenge('account',now).state,now+1),false)
 assert.equal(validChallenge(record,record.state,now+600001),false)
 assert.equal(validChallenge({...record,state:'ش'.repeat(43)},record.state,now+1),false)
})
test('real RSA verification requires verified Gmail, good state nonce and token claims',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('RS256',{extractable:true})
 const jwk=await exportJWK(publicKey);jwk.kid='test';jwk.alg='RS256'
 const keys=createLocalJWKSet({keys:[jwk]})
 const nonce=challenge().nonce,now=Date.now(),issued=Math.floor(now/1000)
 const claims={email:'test@example.invalid',email_verified:true,nonce,sub:'unique-google-id',name:'Test'}
 const token=(overrides={},aud=client,issuer='https://accounts.google.com',expiry=issued+300)=>new SignJWT({...claims,email:'customer.test@gmail.com',...overrides}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuedAt(issued).setExpirationTime(expiry).setIssuer(issuer).setAudience(aud).sign(privateKey)
 const valid=await identityFromToken(await token(),client,nonce,{keys,now})
 assert.equal(valid.email,'customer.test@gmail.com');assert.equal(valid.subject,'unique-google-id')
 await assert.rejects(identityFromToken(await token({email_verified:false}),client,nonce,{keys,now}),{reason:'verify_google_email'})
 await assert.rejects(identityFromToken(await token({email:'some@example.com'}),client,nonce,{keys,now}),{reason:'email_method'})
 const wrong=[await token({nonce:'wrong'}),await token({azp:'other'}),await token({},'other'),await token({},client,'https://evil.test'),await token({},client,undefined,issued-60)]
 for(const t of wrong)await assert.rejects(identityFromToken(t,client,nonce,{keys,now}))
 const tampered=(await token()).split('.');tampered[2]=(tampered[2][0]==='x'?'y':'x')+tampered[2].slice(1);await assert.rejects(identityFromToken(tampered.join('.'),client,nonce,{keys,now}))
})
test('server exchange is fixed to Google and binds code verifier, redirect and secret',async()=>{
 const record=challenge()
 const t=await exchange(config,record,'test-code',async(url,opt)=>{
 assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(opt.redirect,'error')
 assert.equal(opt.body.get('code_verifier'),record.verifier);assert.equal(opt.body.get('redirect_uri'),callback)
 return new Response(JSON.stringify({id_token:'synthetic'}),{status:200})
 })
 assert.equal(t,'synthetic')
 await assert.rejects(exchange(config,record,'test-code',async()=>new Response('',{status:400})))
})
test('existing staff email can never create a customer session by Google',async()=>{
 const db={prepare(sql){return {bind(){return {first:async()=>sql.includes('customer_google_identities')?null:{id:1,role:'admin'}}}}}}
 await assert.rejects(accountForGoogle(db,{subject:'id',email:'admin@gmail.com',name:'Admin'}),/Customer account/)
})
test('an unverified existing customer cannot be claimed by Google',async()=>{
 const db={prepare(sql){return {bind(){return {first:async()=>sql.includes('customer_google_identities')?null:{id:1,role:'customer'},run:async()=>{assert.match(sql,/JOIN customer_email_verified/);return {meta:{changes:0}}}}}}}}
 await assert.rejects(accountForGoogle(db,{subject:'id',email:'customer@gmail.com',name:'Customer'}),{reason:'link_required'})
})

test('new Google customer is created only after verified identity, with no usable password',async()=>{
 const actual={id:9,email:'new@gmail.com',google_email:'new@gmail.com',name:'New',role:'customer'}
 let created=false,batchCount=0
 const db={prepare(sql){return {bind(...args){return {sql,args,first:async()=>sql.includes('customer_google_identities')?(created?actual:null):null}}}},async batch(stmts){
  batchCount++;assert.match(stmts[0].sql,/VALUES\(\?,\?,'!',\?,'customer'\)/)
  assert.match(stmts[1].sql,/WHERE email=\? AND salt=\? AND password_hash='!' AND role='customer'/)
  assert.match(stmts[2].sql,/INSERT INTO customer_email_verified/)
  created=true
 }}
 assert.deepEqual(await accountForGoogle(db,{subject:'id',email:'new@gmail.com',name:'New'}),actual)
 assert.deepEqual(await accountForGoogle(db,{subject:'id',email:'new@gmail.com',name:'New'}),actual)
 assert.equal(batchCount,1)
 await assert.rejects(accountForGoogle(db,{subject:'id',email:'other@gmail.com',name:'Other'}),/identity changed/)
})
test('verified existing customer remains on original account and cannot use staff role',async()=>{
 const actual={id:8,email:'old@gmail.com',google_email:'old@gmail.com',name:'Old',role:'customer'}
 let linked=false
 const db={prepare(sql){return {bind(){return {first:async()=>sql.includes('customer_google_identities')?(linked?actual:null):actual,run:async()=>{assert.match(sql,/JOIN customer_email_verified/);assert.match(sql,/u.role='customer'/);linked=true}}}}}}
 assert.deepEqual(await accountForGoogle(db,{subject:'id',email:'old@gmail.com',name:'Old'}),actual)
})

test('callback gives distinct safe guidance and never leaks the identity or token',async()=>{
 const {readFileSync}=await import('node:fs')
 const callbackSource=readFileSync(new URL('../server/api/customer-google/callback.get.js',import.meta.url),'utf8')
 const ui=readFileSync(new URL('../components/Storefront.vue',import.meta.url),'utf8')
 for(const reason of ['verify_google_email','email_method','link_required','expired','denied','unavailable'])assert.ok(callbackSource.includes("'"+reason+"'")&&ui.includes(reason+':'))
 assert.match(callbackSource,/accountForGoogle\(getDB\(event\),identity\)/)
 assert.match(callbackSource,/await createSession\(event,user\)/)
 assert.doesNotMatch(callbackSource,/console\.(?:warn|log|error)\([^\n]*(?:error\.|identity\.|q\.code|token)/)
 assert.match(ui,/حساب شما خودکار ساخته می‌شود/)
})

test('Google verification carries only a short-lived display-only email, not a credential',()=>{
 const now=1000000,email='new@gmail.com'
 const raw=JSON.stringify({email,reason:'verify_google_email',expires:now+600000})
 assert.deepEqual(googlePrefill(raw,now),{email,reason:'verify_google_email'})
 assert.equal(googlePrefill(raw,now+600000),null)
 assert.equal(googlePrefill(JSON.stringify({email,reason:'session',expires:now+100}),now),null)
 assert.equal(googlePrefill(JSON.stringify({email:'fake@sms.meditoos.invalid',reason:'email_method',expires:now+100}),now),null)
 assert.equal(new GoogleLoginError('verify_google_email','test',email).email,email)
})
test('verification page displays the selected address and asks for code only',async()=>{
 const {readFileSync}=await import('node:fs')
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const page=read('../pages/email-access.vue'),entry=read('../components/EmailOtpEntry.vue')
 assert.match(page,/googleEmail.value=r.prefill.email/)
 assert.match(page,/:email="googleEmail" :online="online" :auto-send="false"/)
 assert.match(page,/accountEmail.value=me.email/)
 assert.match(page,/run\('verify'\)/)
 assert.match(entry,/if\(props.autoSend\)void send\(\)/)
 const finish=read('../server/api/customer-google/callback.get.js')
 assert.match(finish,/setCookie\(event,pendingCookie/)
 assert.match(finish,/email-access\?mode=google&next=/)
 assert.doesNotMatch(finish,/email-access[^\n]*error.email/)
})
