import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const site='https://meditoos.ir'
for(const path of ['/surveys','/surveys/','/surveys?workshop=1','/dashboard/saba-capacity-survey?monthly=1','/dashboard/saba-capacity-survey?workshop=1','/dashboard/saba-capacity-survey?workshop=2','/api/admin/session']){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,r.status,r.headers.get('cache-control'))
 assert.equal(r.status,path.startsWith('/api')?403:302)
 if(r.status===302)assert.equal(new URL(r.headers.get('location'),site).pathname,'/dashboard')
 if(path.startsWith('/surveys')){
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.doesNotMatch(await r.text(),/workshop=|monthly=|پرسشنامه/)
 }
}
for(const asset of ['saba-planner-goods.mjs','saba-surveys.svg']){
 const r=await fetch(site+'/'+asset)
 assert.equal(r.status,200)
 assert.equal((await r.text()).trim(),readFileSync('public/'+asset,'utf8').trim())
 console.log('PASSED published asset',asset)
}
const main=await (await fetch(site+'/')).text()
assert(!main.includes('saba-surveys.svg'))
console.log('PASSED public homepage icon unaffected')