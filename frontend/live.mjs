import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const site='https://meditoos.ir'
for(const path of ['/surveys','/surveys/','/surveys?workshop=1','/dashboard/saba-capacity-survey?monthly=1','/dashboard/saba-capacity-survey?workshop=1','/dashboard/saba-capacity-survey?workshop=2','/api/admin/session','/api/admin/saba-planner-goods']){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,r.status,r.headers.get('cache-control'))
 assert.equal(r.status,path.startsWith('/surveys')?200:path.startsWith('/api')?403:302)
 if(r.status===302)assert.equal(new URL(r.headers.get('location'),site).pathname,'/dashboard')
 if(path.startsWith('/surveys')){
  assert.match(r.headers.get('cache-control'),/no-store/)
  const html=await r.text();assert.match(html,/ورود به پنل/);assert.match(html,/saba-surveys-company-logo.svg/);assert.doesNotMatch(html.replaceAll('\\u002F','/').replace('"/surveys?workshop=1"','""'),/workshop=|monthly=|dashboard\/saba-capacity-survey|saba-production-planner|saba-planner-goods/)
 }
}
for(const asset of ['saba-surveys-company-logo.svg','saba-surveys.svg']){
 const r=await fetch(site+'/'+asset)
 assert.equal(r.status,200)
 assert.equal((await r.text()).trim(),readFileSync('public/'+asset,'utf8').trim())
 console.log('PASSED published asset',asset)
}
const main=await (await fetch(site+'/')).text()
assert(!main.includes('saba-surveys.svg'))
console.log('PASSED public homepage icon unaffected')