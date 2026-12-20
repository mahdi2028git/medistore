import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const child=spawn(process.execPath,['node_modules/nuxt/bin/nuxt.mjs','dev','--host','127.0.0.1','--port','3127'],{stdio:'inherit'})
const url='http://127.0.0.1:3127'
try {
  let last='not started', ready=false
  for(let n=0;n<40;n++){
    if(child.exitCode!==null)throw Error('Nuxt quit early: '+child.exitCode)
    try{
      const response=await fetch(url+'/',{signal:AbortSignal.timeout(5000)})
      const html=await response.text()
      last='HTTP '+response.status
      if(response.status===200&&/__nuxt|\/_nuxt\//.test(html)){ready=true;break}
    }catch(error){last=(error.cause?.code||error.name)+': '+error.message}
    await delay(1500)
  }
  assert.ok(ready,'Nuxt homepage should render, last result: '+last)
  for(const path of ['/surveys','/dashboard/planning']){
    const response=await fetch(url+path,{signal:AbortSignal.timeout(15000)})
    assert.equal(response.status,200,path)
  }
  const guard=await fetch(url+'/api/admin/catalog-import',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)})
  assert.ok([401,403].includes(guard.status),'Expected unauthorized import rejection, got '+guard.status)
  console.log('Windows Nuxt development startup and routes verified')
}finally{child.kill()}
