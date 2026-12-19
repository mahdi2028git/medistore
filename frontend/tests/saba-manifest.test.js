import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handleSabaRequest,SABA_PREFIX} from '../server/utils/saba-integration.js'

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
