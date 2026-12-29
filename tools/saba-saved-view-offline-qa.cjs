const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright')
;(async()=>{
 const publicDir=path.resolve('frontend/public'),seen=[]
 let deny=false
 const files=new Map([['/meditoos-sw.js','application/javascript'],['/saba-saved-production-v1.mjs','application/javascript'],['/saba-saved-viewer-v1.mjs','application/javascript'],['/saba-saved-production.html','text/html']])
 const server=http.createServer(async(req,res)=>{
  seen.push(req.method+' '+req.url)
  try {
   const url=new URL(req.url,'http://127.0.0.1')
   if(files.has(url.pathname)){res.writeHead(200,{'Content-Type':files.get(url.pathname)+'; charset=utf-8','Cache-Control':'no-store'});res.end(await fs.readFile(path.join(publicDir,url.pathname.slice(1))));return}
   if(['/production','/production/reports'].includes(url.pathname)){res.writeHead(deny?403:200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});res.end(deny?'<!doctype html><h1>DENIED</h1>':'<!doctype html><h1>LIVE PRIVATE PAGE</h1>');return}
   if(url.pathname==='/api/products'){res.writeHead(200,{'Content-Type':'application/json'});res.end('[]');return}
   res.writeHead(404).end('not found')
  }catch(e){res.writeHead(500).end(String(e))}
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch()
 try{
  const c=await browser.newContext({viewport:{width:390,height:844}}),page=await c.newPage(),password='a strong unique device passphrase 5482'
  const errors=[];page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(root+'/production')
  await page.evaluate(async pass=>{
   const m=await import('/saba-saved-production-v1.mjs'),today='1405/10/08'
   await m.prepareViewer()
   await m.saveSnapshot(m.planSnapshot({shop:'1',month:'1405/10',today,revision:1,targets:[{code:'3040006',name:'PLAN-PRIVATE',unit:'عدد',quantity:500,actual:20}],rows:[{code:'3040006',unit:'عدد',quantity:100,date:'1405/10/09'}]},['1']),pass)
   await m.saveSnapshot(m.reportsSnapshot({allowed:['1'],today,filter:'visible',month:'all',page:1,pageCount:1,reports:[{shop:'1',date:today,id:'x',status:'registered',rows:[{name:'REPORT-PRIVATE',unit:'عدد',quantity:10}]}]},['1']),pass)
  },password)
  const cachesBefore=await page.evaluate(async()=>{const out=[];for(const name of await caches.keys())for(const r of await(await caches.open(name)).keys())out.push(new URL(r.url).pathname);return out})
  assert.ok(cachesBefore.includes('/saba-saved-production.html'));assert.ok(!cachesBefore.includes('/production'));assert.ok(!cachesBefore.includes('/production/reports'))
  const storage=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage)))
  assert.doesNotMatch(storage,/PLAN-PRIVATE|REPORT-PRIVATE|1405\/10/)
  await c.setOffline(true)
  await page.goto(root+'/production')
  await page.locator('#availability').waitFor({state:'visible'})
  assert.match(await page.locator('header').innerText(),/فقط مشاهده/)
  assert.equal(await page.locator('#result').isVisible(),false)
  await page.locator('#phrase').fill('incorrect password sufficiently long')
  await page.locator('#unlock').click()
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('باز نشد'))
  assert.equal(await page.locator('#result').isVisible(),false)
  await page.locator('#phrase').fill(password);await page.locator('#unlock').click()
  await page.locator('#result').waitFor({state:'visible'})
  assert.match(await page.locator('#result').innerText(),/PLAN-PRIVATE/)
  assert.doesNotMatch(await page.locator('body').innerText(),/آفلاین|REPORT-PRIVATE/)
  await page.goto(root+'/production/reports')
  await page.locator('#phrase').fill(password);await page.locator('#unlock').click()
  await page.locator('#result').waitFor({state:'visible'})
  assert.match(await page.locator('#result').innerText(),/REPORT-PRIVATE/)
  assert.equal(await page.locator('form').count(),0)
  await page.locator('#lock').click();assert.equal(await page.locator('#result').isVisible(),false)
  try{const response=await page.goto(root+'/api/planning/saba-report-history');assert.fail('Private API unexpectedly responded '+response?.status())}catch(e){assert.match(String(e),/ERR_INTERNET_DISCONNECTED|ERR_FAILED|ERR_ABORTED/)}
  await c.setOffline(false)
  // Chromium network emulation can take a moment to propagate to the service worker.
  // Retry a real navigation until connectivity has returned, then require the live response.
  let recovered='';for(let attempt=0;attempt<10;attempt++){await page.goto(root+'/production');recovered=await page.locator('h1').innerText();if(recovered.includes('LIVE PRIVATE PAGE'))break;await page.waitForTimeout(300)}
  assert.match(recovered,/LIVE PRIVATE PAGE/)
  deny=true;const response=await page.goto(root+'/production/reports');assert.equal(response.status(),403);assert.match(await page.locator('h1').innerText(),/DENIED/)
  deny=false;await page.goto(root+'/production')
  await page.evaluate(async()=>{const m=await import('/saba-saved-production-v1.mjs');m.clearSavedViews()})
  await c.setOffline(true);await page.goto(root+'/production/reports');await page.locator('#availability').waitFor()
  assert.match(await page.locator('#availability').innerText(),/هنوز نسخه‌ای/)
  assert.equal(await page.locator('#unlock').isDisabled(),true)
  assert.ok(seen.every(x=>x.startsWith('GET ')),JSON.stringify(seen));assert.deepEqual(errors,[])
  await c.close();console.log('PASS real Chromium: explicit encrypted copy, real disconnected route fallback, password/lock, separate confirmed views, no offline write/API cache, live recovery/403, local logout revocation.')
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1})
