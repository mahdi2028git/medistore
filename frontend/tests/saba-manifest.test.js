import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handleSabaRequest,SABA_PREFIX,SABA_PRODUCTION_PREFIX,rewriteSabaWorker,rewriteSabaHtml} from '../server/utils/saba-integration.js'

test('manifest GET and HEAD survive upstream HTML and invalid icons',async t=>{
 const root=SABA_PREFIX+'/'
 globalThis.getRequestURL=()=>new URL('https://meditoos.ir'+root+'saba-manifest.webmanifest')
 globalThis.getMethod=e=>e.method
 t.after(()=>{delete globalThis.getRequestURL;delete globalThis.getMethod})
 for(const body of ['<html>fallback</html>', '{"icons":[{}]}']){
  const context={cloudflare:{env:{SABA_PLANNER:{fetch:async()=>new Response(body)}}}}
  for(const method of ['GET','HEAD']){
   const response=await handleSabaRequest({method,context})
   assert.equal(response.status,200)
   assert.match(response.headers.get('content-type'),/^application\/manifest\+json/)
   if(method==='HEAD'){assert.equal(response.body,null);continue}
   const data=await response.json()
   for(const key of ['scope','id','start_url'])assert.equal(data[key],root)
   assert.deepEqual(data.icons.map(i=>i.src),[192,512].map(n=>root+'saba-icon-'+n+'.png'))
  }
 }
})

test('scoped Saba icons resolve to published PNG assets without an HTML proxy',async t=>{
 globalThis.getRequestURL=e=>new URL('https://meditoos.ir'+SABA_PREFIX+'/saba-icon-'+e.size+'.png')
 globalThis.getMethod=()=> 'GET'
 t.after(()=>{delete globalThis.getRequestURL;delete globalThis.getMethod})
 for(const size of [192,512]){
  const r=await handleSabaRequest({size})
  assert.equal(r.status,302)
  assert.equal(r.headers.get('location'),size===192?'/meditoos-icon-192.png':'/meditoos-icon.png')
 }
})

test('an HTML fallback cannot be installed as executable worker code',async t=>{
 globalThis.getRequestURL=()=>new URL('https://meditoos.ir'+SABA_PREFIX+'/saba-offline.js')
 globalThis.getMethod=()=> 'GET'
 t.after(()=>{delete globalThis.getRequestURL;delete globalThis.getMethod})
 const context={cloudflare:{env:{SABA_PLANNER:{fetch:async()=>new Response('<html>',{headers:{'content-type':'text/html'}})}}}}
 const r=await handleSabaRequest({context})
 assert.match(r.headers.get('content-type'),/^application\/javascript/)
 assert.equal(r.headers.get('service-worker-allowed'),SABA_PREFIX+'/')
 assert.doesNotMatch(await r.text(),/html|caches|fetch/)
})

test('canonical production calculator has distinct scoped manifest and worker; legacy scope remains',async t=>{
 const root=SABA_PRODUCTION_PREFIX+'/'
 globalThis.getRequestURL=()=>new URL('https://meditoos.ir'+root+'saba-manifest.webmanifest');globalThis.getMethod=()=> 'GET'
 t.after(()=>{delete globalThis.getRequestURL;delete globalThis.getMethod})
 const r=await handleSabaRequest({context:{}});assert.equal(r.status,200);assert.equal((await r.json()).scope,root)
 assert.match(rewriteSabaWorker('saba-calculator-offline-v1; "/"',root),/meditoos-saba-production-offline-v1/)
 assert.ok(rewriteSabaHtml('<a href="/settings">x</a>',root).includes(root+'settings'))
 assert.ok(rewriteSabaHtml('<a href="/settings">x</a>').includes(SABA_PREFIX+'/settings'))
})
