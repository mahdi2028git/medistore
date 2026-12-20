import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const site='https://meditoos.ir'
for(const path of ['/dashboard/saba-capacity-survey?monthly=1','/dashboard/saba-capacity-survey?workshop=1','/dashboard/saba-capacity-survey?workshop=2','/api/admin/saba-planner-goods','/api/admin/session']){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,r.status)
 assert.equal(r.status,path.startsWith('/api')?403:302)
 if(r.status===302)assert.equal(new URL(r.headers.get('location'),site).pathname,'/dashboard')
}
const js=await fetch(site+'/saba-planner-goods.mjs')
assert.equal(js.status,200)
assert((await js.text()).trim()===readFileSync('public/saba-planner-goods.mjs','utf8').trim())
console.log('PASSED published monthly entry, anonymous redirect and goods protection')