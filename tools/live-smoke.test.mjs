import test from 'node:test'
import assert from 'node:assert/strict'
const base='https://meditoos.ir',imed=base+'/dashboard/imed-manager'
const direct='https://imed-manager-site.mahdigithub28.workers.dev'
async function get(url,options={}){return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(20000),...options})}
test('public storefront and catalog',async()=>{
 const home=await get(base+'/');assert.equal(home.status,200);const homeHtml=await home.text();assert.match(homeHtml,/مدیتوس/);if(process.env.MEDITOOS_VERIFY_BRAND==='true')assert.doesNotMatch(homeHtml,/مد[یيى][\s\u200c\u200d-]*طوس/)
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

test('internal Saba calendar and surveys deny anonymous access without data',async()=>{
 for(const path of ['/surveys','/surveys?workshop=1','/surveys?workshop=2','/production/reports','/production/targets','/production/hourly-capacity','/production/set-capacity','/production/settings','/production/calculator/','/production/orders','/production/review','/production/flow','/production/cut-formulas','/production/report-review','/production/capacity-report','/production/daily-report','/production/team-archive','/api/planning/saba-internal-calendar','/api/planning/saba-report-history','/api/planning/saba-report-history?workshop=2','/dashboard/saba-product-targets','/api/planning/saba-product-targets?workshop=1&month=1405%2F10']){
  const response=await get(base+path)
  assert.ok([401,403].includes(response.status),path)
  const html=await response.text()
  assert.doesNotMatch(html,/public-calendar|\/workshop-daily-report\?workshop=|actualTotals/)
 }
})
test('catalog product URLs and cart open as separate public views',async()=>{
 const catalog=await get(base+'/api/products');assert.equal(catalog.status,200)
 const rows=await catalog.json()
 assert.ok(Array.isArray(rows)&&rows.some(row=>Number.isSafeInteger(Number(row.id))))
 const id=Number(rows.find(row=>Number.isSafeInteger(Number(row.id))).id)
 const [detail,cart]=await Promise.all([get(base+'/products/'+id),get(base+'/cart')])
 assert.equal(detail.status,200);assert.equal(cart.status,200)
 assert.ok((await detail.text()).includes('/products/'+id),'Product detail did not include its catalog URL')
 assert.ok((await cart.text()).includes('سبد خرید'),'Cart view did not render')
})

test('Google customer login redirects to fixed Google authorization with PKCE',async()=>{
 const r=await get(base+'/api/customer-google/start?next=%2Faccount')
 assert.ok([302,303,307].includes(r.status))
 const url=new URL(r.headers.get('location'))
 assert.equal(url.origin,'https://accounts.google.com')
 assert.equal(url.pathname,'/o/oauth2/v2/auth')
 assert.equal(url.searchParams.get('redirect_uri'),base+'/api/customer-google/callback')
 assert.equal(url.searchParams.get('code_challenge_method'),'S256')
 for(const field of ['state','nonce','code_challenge'])assert.ok((url.searchParams.get(field)||'').length>=32)
 assert.match(r.headers.get('set-cookie')||'',/HttpOnly/i)
 assert.match(r.headers.get('set-cookie')||'',/Secure/i)
})

test('optional live BGE-M3 product search obeys lexical and exact constraints',{skip:process.env.MEDITOOS_VERIFY_SEMANTIC!=='true'},async()=>{
 const {searchCandidates}=await import('../frontend/server/utils/public-semantic-search.mjs')
 const catalog=await get(base+'/api/products');assert.equal(catalog.status,200)
 const rows=await catalog.json();assert.ok(Array.isArray(rows))
 // Fixed, synthetic product phrases only. Never copy a customer query or private data.
 const probes=['گان بیمار','کلاه بیمار','شلوار بیمار','شان بیمارستانی','ملحفه بیمارستانی','گان بیمارستانی','روبالشی بیمارستانی']
 const possible=probes.map(query=>({query,scope:searchCandidates(rows,query)})).filter(x=>x.scope)
 const chosen=possible.find(x=>x.scope.mode==='rerank'&&x.scope.candidates.length>=2)
 assert.ok(chosen,'No eligible category-anchored multi-result lexical query in live catalog; no inference attempted')
 const request=async query=>{
  const r=await get(base+'/api/product-semantic-search',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({query})})
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control')||'',/no-store/);return r.json()
 }
 assert.deepEqual(await request('گان ۹۹۹۹۹۹۹'),{mode:'lexical',ids:[]},'Numeric/identifier constraint must bypass neural inference')
 const result=await request(chosen.query)
 assert.equal(result.mode,'rerank','Expected active real neural rerank; lexical fallback is not a successful integration test')
 assert.ok(Array.isArray(result.ids)&&result.ids.length>=2)
 const expected=chosen.scope.candidates.map(p=>p.id).sort((a,b)=>a-b)
 assert.deepEqual([...result.ids].sort((a,b)=>a-b),expected,'Neural ranking may not insert unrelated product IDs')
 console.log('Live BGE-M3 rerank returned the original lexical candidate set; numeric fallback verified; one eligible probe.')
})

test('native report and login reachability and recovery diagnostics',async()=>{
 const checks=[]
 for(const path of ['/workshop-daily-report?workshop=1&date=1405%2F10%2F05','/production/workshop-report?workshop=1&date=1405%2F10%2F05','/login']){
  const r=await get(base+path),html=await r.text()
  checks.push({path,status:r.status,cache:r.headers.get('cache-control'),title:path!=='/login'?html.includes('گزارش روزانه تولید'):html.includes('ورود'),recovery:html.includes('meditoos-connection-recovery')})
 }
 const native=await get(base+'/api/planning/saba-operator-report?workshop=1')
 const review=await get(base+'/api/admin/saba-operator-report-review')
 const post=await get(base+'/api/planning/saba-operator-report?action=semantic-search',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({shop:'1',station:'11',stage:'',query:'برش گان'})})
 console.log(JSON.stringify({checks,native:native.status,review:review.status,post:post.status}))
 assert(checks.every(c=>c.status===200&&c.title))
 assert([401,403].includes(native.status));assert([401,403].includes(review.status));assert([401,403].includes(post.status))
})

test('SMS status retains public boolean contract; unauthenticated credit probe denied',async()=>{
 const status=await get(base+'/api/customer-sms/status')
 assert.equal(status.status,200);assert.match(status.headers.get('cache-control')||'',/no-store/)
 const data=await status.json();assert.deepEqual(Object.keys(data).sort(),['enabled','resetEnabled']);assert.equal(typeof data.enabled,'boolean');assert.equal(typeof data.resetEnabled,'boolean')
 const admin=await get(base+'/api/admin/sms-provider-check',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'})
 assert.equal(admin.status,403)
})

test('native customer profile page is reachable; anonymous private profile reads and writes denied',async()=>{
 const page=await get(base+'/customer-profile')
 assert.equal(page.status,200);assert.match(await page.text(),/تکمیل حساب/)
 const privateProfile=await get(base+'/api/customer-profile')
 assert.equal(privateProfile.status,401);assert.match(privateProfile.headers.get('cache-control')||'',/no-store/)
 const save=await get(base+'/api/customer-profile',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({action:'save'})})
 assert.equal(save.status,401)
 const send=await get(base+'/api/customer-profile',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({action:'send-email'})})
 assert.equal(send.status,401)
})

test('email status returns only public capabilities and no provider diagnostics',async()=>{
 const status=await get(base+'/api/customer-email/status')
 assert.equal(status.status,200);assert.match(status.headers.get('cache-control')||'',/no-store/)
 const data=await status.json();assert.deepEqual(Object.keys(data).sort(),['authEnabled','enabled','publicEnabled'])
 assert.equal(typeof data.enabled,'boolean');assert.equal(typeof data.publicEnabled,'boolean');assert.equal(typeof data.authEnabled,'boolean')
 if(data.authEnabled)assert.equal(data.publicEnabled,true)
})
