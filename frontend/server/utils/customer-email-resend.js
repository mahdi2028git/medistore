const endpoint='https://api.resend.com/emails'
const categories=['provider_authorization','provider_throttled','provider_unavailable','provider_request_rejected','provider_unexpected_status','network_timeout','network_failure','network_dns','network_tls','network_connection_lost','network_connection_refused','network_policy','provider_redirect_same_origin','provider_redirect_cross_origin','provider_redirect_unknown','provider_invalid_json','provider_missing_receipt','accepted','config_unavailable']
const names=['restricted_api_key','invalid_api_key','missing_api_key','validation_error','invalid_from_address','invalid_to_address','rate_limit_exceeded','daily_quota_exceeded','monthly_quota_exceeded','domain_not_verified','invalid_access','not_found','internal_server_error']
const statusNumber=n=>Number.isSafeInteger(n)&&n>=0&&n<=599?n:0
export function safeEmailDiagnostic(category,status=0,provider=''){
 return {category:categories.includes(category)?category:'network_failure',httpStatus:statusNumber(status),providerCode:names.includes(provider)?provider:''}
}
function deliveryFailure(diagnostic){
 const e=new Error('Email delivery not accepted')
 e.deliveryCategory=diagnostic.category
 e.deliveryDiagnostic=diagnostic
 return e
}
const categoryForStatus=status=>status===401||status===403?'provider_authorization':status===429?'provider_throttled':status>=500?'provider_unavailable':status>=400&&status<500?'provider_request_rejected':'provider_unexpected_status'
function networkCategory(e){
 if(e?.name==='TimeoutError'||e?.name==='AbortError')return 'network_timeout'
 const details=[e?.code,e?.message,e?.cause?.code,e?.cause?.message].filter(x=>typeof x==='string').join(' ').slice(0,1500)
 if(/\b(?:ENOTFOUND|EAI_AGAIN|ENODATA)\b|dns|name resolution|getaddrinfo/i.test(details))return 'network_dns'
 if(/certificate|\bTLS\b|\bSSL\b|handshake|ERR_(?:TLS|SSL)|CERT_/i.test(details))return 'network_tls'
 if(/ECONNREFUSED|connection refused/i.test(details))return 'network_connection_refused'
 if(/ECONNRESET|EHOSTUNREACH|connection (?:reset|lost|closed)|socket (?:hang up|closed|disconnected)/i.test(details))return 'network_connection_lost'
 if(/blocked|not permitted|prohibited|access denied/i.test(details))return 'network_policy'
 if(/ETIMEDOUT|timed?\s*out|timeout/i.test(details))return 'network_timeout'
 return 'network_failure'
}
const senderOk=x=>x==='onboarding@resend.dev'||/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*meditoos\.ir$/i.test(x)
const keyOk=key=>typeof key==='string'&&/^re_[a-zA-Z0-9_-]+$/.test(key)
async function requestResend(key,url,options,send,expectedDomain=''){
 let res
 try{res=await send(url,{...options,redirect:'manual',signal:AbortSignal.timeout(8000),headers:{authorization:'Bearer '+key,...(options.method==='POST'?{'content-type':'application/json'}:{})}})}
 catch(e){return {diagnostic:safeEmailDiagnostic(networkCategory(e))}}
 const status=statusNumber(res.status)
 if(status>=300&&status<400){
  let category='provider_redirect_unknown'
  try{const location=res.headers?.get?.('location');if(location)category=new URL(location,url).origin===new URL(url).origin?'provider_redirect_same_origin':'provider_redirect_cross_origin'}catch{}
  try{await res.body?.cancel()}catch{}
  return {diagnostic:safeEmailDiagnostic(category,status)}
 }
 if(res.ok&&options.method==='GET'){
  // Inspect only an exact configured sender domain if present on this bounded page.
  // Never return domain names, records, IDs, other account data, or response text.
  let domainVerified='unknown'
  try{
   const len=res.headers?.get?.('content-length')
   if(len&&Number(len)>8192)throw Error()
   const result=await res.json(),match=Array.isArray(result?.data)?result.data.find(x=>typeof x.name==='string'&&x.name.toLowerCase()===expectedDomain):null
   if(match?.status==='verified')domainVerified='yes'
   else if(['not_started','pending','failed','temporary_failure'].includes(match?.status))domainVerified='no'
  }catch{}
  return {diagnostic:safeEmailDiagnostic('accepted',status),domainVerified}
 }
 let result
 try{const len=res.headers?.get?.('content-length');if(len&&Number(len)>8192)throw Error();result=await res.json()}catch{}
 if(!res.ok){
  // Never emit any raw provider message or name; classify only recognized fixed values.
  const name=typeof result?.name==='string'?result.name:''
  const detail=typeof result?.message==='string'?result.message.slice(0,1500):''
  const provider=/domain.{0,150}(?:not verified|unverified)|verify.{0,150}domain/i.test(detail)?'domain_not_verified':name
  return {diagnostic:safeEmailDiagnostic(categoryForStatus(status),status,provider)}
 }
 if(!result)return {diagnostic:safeEmailDiagnostic('provider_invalid_json',status)}
 if(typeof result.id!=='string'||!result.id)return {diagnostic:safeEmailDiagnostic('provider_missing_receipt',status)}
 return {diagnostic:safeEmailDiagnostic('accepted',status)}
}
export function resendPilotSender(env,send=fetch){
 const key=env.RESEND_API_KEY
 const from=typeof env.RESEND_FROM==='string'?env.RESEND_FROM.trim().toLowerCase():''
 if(env.RESEND_PILOT_REAL_DELIVERY!=='1'||!keyOk(key)||!senderOk(from))return null
 return {async send(message){
  const {diagnostic}=await requestResend(key,endpoint,{method:'POST',body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text,...(typeof message.html==='string'?{html:message.html}:{})})},send)
  if(diagnostic.category!=='accepted')throw deliveryFailure(diagnostic)
  return diagnostic
 }}
}
export async function resendConnectivityProbe(env,send=fetch){
 if(!keyOk(env?.RESEND_API_KEY))return safeEmailDiagnostic('config_unavailable')
 const expectedDomain=typeof env.RESEND_FROM==='string'?env.RESEND_FROM.trim().toLowerCase().split('@')[1]||'':''
 const {diagnostic,domainVerified}=await requestResend(env.RESEND_API_KEY,'https://api.resend.com/domains?limit=1',{method:'GET'},send,expectedDomain)
 return {...diagnostic,domainVerified:domainVerified||'unknown'}
}
