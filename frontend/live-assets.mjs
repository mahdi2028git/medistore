import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const site='https://meditoos.ir'
for(const path of ['/','/login','/dashboard','/dashboard/saba-production-planner/','/dashboard/saba-capacity-survey?workshop=1','/dashboard/saba-capacity-survey?workshop=2','/api/admin/saba-planner-goods']){
 const res=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,res.status)
 if(path==='/dashboard/saba-production-planner/'&&res.status===200){
  const shell=await res.text()
  assert(shell.includes('src="/saba-planner-goods.mjs"'))
  assert(shell.includes('id="saba-goods" class="noprint"></div>'))
  assert(!shell.includes('saba-customer.mjs'))
  console.log('PASSED empty customer mount in public planner shell')
  continue
 }
 if(path.startsWith('/dashboard/')||path.startsWith('/api/')){
  assert([301,302,303,307,308,401,403].includes(res.status))
  if(res.status<400)assert.equal(new URL(res.headers.get('location'),site).pathname,'/dashboard')
 }else {
  assert.equal(res.status,200)
  const html=await res.text()
  if(path==='/')assert(html.includes('نام کالا، مدل یا اندازه را جستجو کنید'))
  if(path==='/dashboard')assert(!html.includes('برآورد مشتری و مسیر ساخت'))
 }
}
const catalog=await fetch(site+'/api/products')
assert.equal(catalog.status,200)
const products=await catalog.json()
const item=products.find(x=>Number.isSafeInteger(x.id))
assert(item)
const product=await fetch(site+'/products/'+item.id)
assert.equal(product.status,200)
assert((await product.text()).includes('<html'))
console.log('PASSED live catalog and product')
for(const file of ['saba-customer.mjs','saba-planner-goods.mjs','saba-line.mjs','saba-details.mjs','saba-scenarios.mjs']){
 const res=await fetch(site+'/'+file)
 assert.equal(res.status,200)
 const same=(await res.text()).trim()===readFileSync('public/'+file,'utf8').trim()
 assert(same)
 console.log('PASSED live',file)
}