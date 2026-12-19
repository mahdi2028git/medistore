import assert from 'node:assert/strict'
import {readFileSync as readBinary} from 'node:fs'
const site='https://meditoos.ir'
const live=await fetch(site+'/dashboard/saba-capacity-survey',{redirect:'manual'})
console.log('PROBE survey',live.status,live.headers.get('location'),live.headers.get('cache-control'))
const xl=await fetch(site+'/saba-daily.xlsx')
console.log('PROBE template',xl.status,xl.headers.get('content-type'))
assert.equal(xl.status,200)
assert(Buffer.from(await xl.arrayBuffer()).equals(readBinary('public/saba-daily.xlsx')))
const link=await fetch(site+'/saba-planner-goods.mjs')
assert((await link.text()).includes('ثبت روزانه و برآورد تولید'))
assert([301,302,303,307,308,401,403].includes(live.status))
console.log('PASSED live assets and anonymous gate')

for(const filename of ['saba-make-estimate.mjs','saba-planner-goods.mjs']){
 const asset=await fetch(site+'/'+filename)
 assert.equal(asset.status,200)
 assert.equal((await asset.text()).trim(),readBinary('public/'+filename,'utf8').trim())
 console.log('PASSED deployed deadline asset',filename)
}

for(const w of [1,2]){
 const url='/dashboard/saba-capacity-survey?workshop='+w
 const r=await fetch(site+url,{redirect:'manual'})
 assert.equal(r.status,302)
 assert.equal(r.headers.get('location'),'/dashboard')
 assert.match(r.headers.get('cache-control'),/no-store/)
 const js=await (await fetch(site+'/saba-planner-goods.mjs')).text()
 assert(js.includes(url))
 console.log('PASSED workshop',w,'published link, anonymous redirect and privacy')
}
