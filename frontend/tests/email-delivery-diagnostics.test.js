import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {resendPilotSender,resendConnectivityProbe} from '../server/utils/customer-email-resend.js'
import {runArmedResendProbe} from '../server/utils/customer-email-probe.mjs'
const env={MEDITOOS_CUSTOMER_EMAIL_PROVIDER:'resend',RESEND_PILOT_REAL_DELIVERY:'1',RESEND_FROM:'noreply@meditoos.ir',RESEND_API_KEY:'re_synthetic_mock_key'}
const message={to:'dummy@example.test',subject:'synthetic only',text:'PRIVATE synthetic text'}
test('Resend send diagnostics are categorical, no raw recipient/body/key/receipt; manual redirects never followed',async()=>{
 const responses=[
 [async()=>new Response(JSON.stringify({name:'invalid_api_key',message:'PRIVATE'}),{status:401}),'provider_authorization',401,'invalid_api_key'],
 [async()=>new Response(JSON.stringify({name:'validation_error',message:'The PRIVATE domain is not verified'}),{status:403}),'provider_authorization',403,'domain_not_verified'],
 [async()=>new Response(null,{status:302,headers:{location:'https://other.invalid/private'}}),'provider_redirect_cross_origin',302,''],
 [async()=>{throw new TypeError('PRIVATE',{cause:Object.assign(Error('PRIVATE'),{code:'ENOTFOUND'})})},'network_dns',0,''],
 [async()=>Response.json({message:'PRIVATE'}),'provider_missing_receipt',200,'']
 ]
 for(const [request,category,httpStatus,providerCode] of responses){
  let n=0
  const sender=resendPilotSender(env,async(url,options)=>{n++;assert.equal(url,'https://api.resend.com/emails');assert.equal(options.redirect,'manual');return request()})
  await assert.rejects(sender.send(message),e=>{assert.deepEqual(e.deliveryDiagnostic,{category,httpStatus,providerCode});assert(!JSON.stringify(e).includes('PRIVATE'));assert(!JSON.stringify(e).includes(message.to));return true})
  assert.equal(n,1)
 }
 const r=await resendPilotSender(env,async()=>Response.json({id:'private-receipt'})).send(message)
 assert.deepEqual(r,{category:'accepted',httpStatus:200,providerCode:''})
})
test('no-send Resend GET probe claims one attempt; permission rejection is distinct from network',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,run:async()=>({meta:stmt.run(...v)})});return wrap()}}
 let calls=0
 const request=async(url,opts)=>{calls++;assert.equal(url,'https://api.resend.com/domains?limit=1');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.body,undefined);return new Response(JSON.stringify({name:'restricted_api_key',message:'PRIVATE'}),{status:401})}
 const check=arm=>runArmedResendProbe({db,env:{...env,MEDITOOS_CUSTOMER_EMAIL_PROBE_ID:arm},request,time:100})
 await check(undefined);await check('short');assert.equal(calls,0)
 await Promise.all([check('synthetic-email-probe-1'),check('synthetic-email-probe-1')]);assert.equal(calls,1)
 assert.deepEqual({...sql.prepare('SELECT category,http_status,provider_code,domain_verified FROM customer_email_connectivity_probes').get()},{category:'provider_authorization',http_status:401,provider_code:'restricted_api_key',domain_verified:'unknown'})
 const ok=await resendConnectivityProbe(env,async()=>Response.json({data:[{name:'meditoos.ir',status:'verified',id:'PRIVATE'}]}));assert.deepEqual(ok,{category:'accepted',httpStatus:200,providerCode:'',domainVerified:'yes'})
 const absent=await resendConnectivityProbe(env,async()=>Response.json({data:[{name:'other.invalid',status:'verified'}]}));assert.equal(absent.domainVerified,'unknown')
 const fail=await resendConnectivityProbe(env,async()=>{throw Error('PRIVATE')});assert.equal(fail.category,'network_failure');assert.equal(fail.domainVerified,'unknown')
})
