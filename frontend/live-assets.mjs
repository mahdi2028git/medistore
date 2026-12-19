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
