// Generic email/password entry routes an owner ONLY after a verified existing
// admin session. Ordinary credentials stay on their original customer endpoint.
export async function verifiedOwnerPassword(request,email,password,cryptoApi=globalThis.crypto){
 if(!cryptoApi?.subtle||typeof password!=='string'||!password)return false
 let challenge
 try{challenge=await request('/dashboard/imed-manager/api/login/challenge',{method:'POST',body:{email},retry:0})}
 catch(e){if((e?.statusCode??e?.response?.status)===429)throw e;return false}
 if(!challenge?.salt||!/^[a-f0-9]{64}$/.test(challenge.nonce)||challenge.iterations!==310000)return false
 const enc=new TextEncoder()
 const base=await cryptoApi.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 const derived=await cryptoApi.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(challenge.salt),iterations:challenge.iterations,hash:'SHA-256'},base,256)
 const key=await cryptoApi.subtle.importKey('raw',derived,{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const proof=Array.from(new Uint8Array(await cryptoApi.subtle.sign('HMAC',key,enc.encode(challenge.nonce))),x=>x.toString(16).padStart(2,'0')).join('')
 let result
 try{result=await request('/dashboard/imed-manager/api/login',{method:'POST',body:{email,nonce:challenge.nonce,proof},retry:0})}
 catch(e){if((e?.statusCode??e?.response?.status)===429)throw e;return false}
 if(result?.role!=='admin')return false
 // Never grant access based on an email, claimed role, or failed proof.
 const verified=await request('/api/admin/session',{cache:'no-store',retry:0})
 if(verified?.role!=='admin')throw Error('session not confirmed')
 return true
}
