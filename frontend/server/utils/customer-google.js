import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'
export const origin='https://meditoos.ir'
export const callback=origin+'/api/customer-google/callback'
export const cookie='__Host-meditoos-google'
export const pendingCookie='__Host-meditoos-google-prefill'
export const validPrefillEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!email.endsWith('@sms.meditoos.invalid')
export function googlePrefill(value,now=Date.now()){
 try{const record=JSON.parse(value||'null');return record&&validPrefillEmail(record.email)&&['email_method','verify_google_email','link_required'].includes(record.reason)&&Number.isFinite(record.expires)&&record.expires>now&&record.expires<=now+600000?{email:record.email,reason:record.reason}:null}catch{return null}
}
export const destination=value=>typeof value==='string'&&['account','cart','orders','production-register'].includes(value)?value:'account'
export function googleConfig(env){
 const client=env?.MEDITOOS_GOOGLE_CLIENT_ID,secret=env?.MEDITOOS_GOOGLE_CLIENT_SECRET
 return env?.MEDITOOS_GOOGLE_ENABLED==='1'&&typeof client==='string'&&/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(client)&&typeof secret==='string'&&secret.length>=12?{client,secret}:null
}
export class GoogleLoginError extends Error {
 constructor(reason,message,email){super(message);this.name='GoogleLoginError';this.reason=reason;this.email=validPrefillEmail(email)?email:null}
}
const random=()=>randomBytes(32).toString('base64url')
export function challenge(next,now=Date.now()){return {state:random(),nonce:random(),verifier:random(),next:destination(next),auto:typeof next!=='string'||!['account','cart','orders','production-register'].includes(next),expires:now+600000}}
export function validChallenge(record,state,now=Date.now()){
 return !!record&&typeof state==='string'&&typeof record.state==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(record.state)&&/^[a-zA-Z0-9_-]{43}$/.test(state)&&state.length===record.state.length&&timingSafeEqual(Buffer.from(state),Buffer.from(record.state))&&typeof record.expires==='number'&&record.expires>now&&record.expires<=now+600000&&/^[a-zA-Z0-9_-]{43}$/.test(record.nonce||'')&&/^[a-zA-Z0-9_-]{43}$/.test(record.verifier||'')
}
export function authorizationUrl(config,record){
 const params=new URLSearchParams({client_id:config.client,redirect_uri:callback,response_type:'code',scope:'openid email profile',state:record.state,nonce:record.nonce,code_challenge:createHash('sha256').update(record.verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'})
 return 'https://accounts.google.com/o/oauth2/v2/auth?'+params
}
const jwks=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:8000})
export async function identityFromToken(token,client,nonce,{keys=jwks,now=Date.now()}={}){
 if(typeof token!=='string'||token.length>16000)throw Error('Invalid ID token')
 const {payload}=await jwtVerify(token,keys,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:client,requiredClaims:['sub','iat','exp','nonce','email','email_verified'],maxTokenAge:'10 minutes',clockTolerance:5,currentDate:new Date(now)})
 const email=typeof payload.email==='string'?payload.email.trim().toLowerCase():''
 if(payload.nonce!==nonce||email.length>254||typeof payload.sub!=='string'||!/^[a-zA-Z0-9_-]{1,255}$/.test(payload.sub)||typeof payload.azp!=='undefined'&&payload.azp!==client||Array.isArray(payload.aud)&&payload.aud.length!==1)throw Error('Invalid Google identity')
 if(payload.email_verified!==true)throw new GoogleLoginError('verify_google_email','Google email is not verified',email)
 if(!/^[^\s@]+@gmail\.com$/.test(email))throw new GoogleLoginError('email_method','Google email is not a supported Gmail address',email)
 return {subject:payload.sub,email,name:(typeof payload.name==='string'?payload.name.trim().slice(0,100):'')||email.split('@')[0].slice(0,100)}
}
export async function exchange(config,record,code,request=fetch){
 if(typeof code!=='string'||!code||code.length>4096)throw Error('Invalid code')
 const res=await request('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:config.client,client_secret:config.secret,redirect_uri:callback,grant_type:'authorization_code',code_verifier:record.verifier})})
 if(!res.ok)throw Error('Google exchange failed')
 const body=await res.json()
 return body.id_token
}
export async function accountForGoogle(db,identity){
 const {subject,email,name}=identity
 const linked=()=>db.prepare("SELECT u.id,u.email,u.name,u.role,g.email AS google_email FROM customer_google_identities g JOIN users u ON u.id=g.user_id WHERE g.subject=?").bind(subject).first()
 const found=await linked()
 if(found){if(found.email!==email||found.google_email!==email||found.role!=='customer')throw Error('Account identity changed');return found}
 const existing=await db.prepare("SELECT id,role FROM users WHERE email=?").bind(email).first()
 if(existing){
  if(existing.role!=='customer')throw Error('Customer account required')
  // An unverified or conflicting email/password registration must not be silently taken over.
  await db.prepare("INSERT INTO customer_google_identities(subject,user_id,email) SELECT ?,u.id,u.email FROM users u JOIN customer_email_verified v ON v.user_id=u.id AND v.email=u.email WHERE u.id=? AND u.email=? AND u.role='customer' ON CONFLICT DO NOTHING").bind(subject,existing.id,email).run()
 }else{
  const salt=randomUUID()
  await db.batch([
   db.prepare("INSERT INTO users(name,email,password_hash,salt,role) VALUES(?,?,'!',?,'customer') ON CONFLICT(email) DO NOTHING").bind(name,email,salt),
   db.prepare("INSERT INTO customer_google_identities(subject,user_id,email) SELECT ?,id,email FROM users WHERE email=? AND salt=? AND password_hash='!' AND role='customer' ON CONFLICT DO NOTHING").bind(subject,email,salt),
   db.prepare("INSERT INTO customer_email_verified(user_id,email,verified_at) SELECT id,email,? FROM users WHERE email=? AND salt=? AND password_hash=\'!\' AND role=\'customer\' ON CONFLICT DO NOTHING").bind(Math.floor(Date.now()/1000),email,salt)
  ])
 }
 const user=await linked()
 if(!user&&existing)throw new GoogleLoginError('link_required','Account requires verified linking',email)
 if(!user||user.email!==email||user.google_email!==email||user.role!=='customer')throw Error('Account requires verified linking')
 return user
}
export function privateHeaders(event){setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')}
export const cookieOptions={httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:600}
