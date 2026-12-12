import test from 'node:test'
import assert from 'node:assert/strict'
const base='https://meditoos.ir',imed=base+'/dashboard/imed-manager'
const direct='https://imed-manager-site.mahdigithub28.workers.dev'
async function get(url,options={}){return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(20000),...options})}
test('public storefront and catalog',async()=>{
 const home=await get(base+'/');assert.equal(home.status,200);assert.match(await home.text(),/مدی.?طوس|مدیتوس/)
 const res=await get(base+'/api/products');assert.equal(res.status,200);const data=await res.json();assert.ok(Array.isArray(data));assert.ok(data.length>0);assert.ok(data.every(p=>p.id&&p.name))
})
test('central login and recovery pages remain available',async()=>{
 for(const path of ['/dashboard','/dashboard/imed-manager/login','/dashboard/imed-manager/forgot-password.html']){const r=await get(base+path);assert.equal(r.status,200,path);assert.match(await r.text(),/ورود|رمز/)}
})
test('private IMED routes reject unauthenticated access',async()=>{
 const r=await get(imed+'/api/mihan-graph');assert.equal(r.status,403)
 assert.equal((await get(imed+'/api/session')).status,401)
 assert.equal((await get(direct+'/api/session')).status,401)
 const u=await get(imed+'/users.html');assert.equal(u.status,302);assert.match(u.headers.get('location'),/\/login/)
})
test('invalid invitation cannot register or open administration',async()=>{
 for(const path of ['/api/invitations/verify','/api/invitations/accept']){const r=await get(imed+path,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({token:'invalid'})});assert.equal(r.status,400,path)}
 const r=await get(imed+'/api/admin/invitations',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'});assert.equal(r.status,403)
})
test('wrong origin is denied before login processing',async()=>{
 const r=await get(imed+'/api/login/challenge',{method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json'},body:'{}'});assert.equal(r.status,403)
})
test('Saba calculator and scoped manifest',async()=>{
 const r=await get(base+'/dashboard/saba-production-planner/');assert.equal(r.status,200)
 assert.match(await r.text(),/تولیدیار|کارخانه.?یار/)
 const m=await get(base+'/dashboard/saba-production-planner/saba-manifest.webmanifest');assert.equal(m.status,200);const j=await m.json();assert.equal(j.scope,'/dashboard/saba-production-planner/')
})
