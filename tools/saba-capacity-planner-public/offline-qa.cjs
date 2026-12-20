const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
const worker=(await import('./worker.mjs')).default;
const all=[];
const server=http.createServer(async(req,res)=>{
try{all.push(req.method+' '+req.url);const request=new Request('http://127.0.0.1'+req.url,{method:req.method});const out=await worker.fetch(request);res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));}catch(e){res.writeHead(500).end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+server.address().port;
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'saba-offline-'));
const browser=await chromium.launch();
const original={products:{'1-0':{days:'20',hours:'8',eff:'100',materials:'100',finished:'10',active0:true,active1:false,active2:false,active3:false,active4:false}},orders:[{key:'1-0',qty:5,no:'synthetic-1',due:'',status:'confirmed'}],otherMetadata:'must remain'};
try{for(const viewport of [{width:390,height:844},{width:1440,height:1000}]){
 const c=await browser.newContext({viewport,acceptDownloads:true});const page=await c.newPage();const errors=[];const network=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>network.push(r.url()));
 await page.addInitScript(d=>{const k='saba-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(d));},original);
 await page.goto(root+'/production-planner');await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>new Promise(r=>{if(navigator.serviceWorker.controller)r();else navigator.serviceWorker.addEventListener('controllerchange',r,{once:true})})));
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-v2'))),original);
 await c.setOffline(true);
 await page.reload();await page.locator('[data-tab="sabaDaily"]').click();
 assert.match(await page.locator('#sdOffline').innerText(),/آفلاین/);
 await page.locator('#sdGood').fill('40');await page.locator('#sdSave').click();
 assert.match(await page.locator('#sdRows').innerText(),/۴۰/);
 await page.reload();await page.locator('[data-tab="sabaDaily"]').click();
 assert.match(await page.locator('#sdRows').innerText(),/۴۰/);
 await page.locator('#shop').selectOption('2');assert.match(await page.locator('#sdRows').innerText(),/هنوز/);await page.locator('#shop').selectOption('1');
 await page.locator('#sdDays').fill('2');await page.locator('#sdEstimate').click();
 assert.match(await page.locator('#sdResult').innerText(),/توان تولید: ۸۰ واحد \| قابل پذیرش: ۸۵ واحد/);
 const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#sdPdf').click()]);
 const out=path.join(temp,viewport.width+'.pdf');await d.saveAs(out);
 const info=execFileSync('pdfinfo',[out],{encoding:'utf8'});assert.match(info,/^Pages:\s+1\s*$/m);assert.match(info,/^Page size:\s+595 x 842 pts(?: \(A4\))?\s*$/m);
 const png=out+'-render';execFileSync('pdftoppm',['-r','35','-png','-singlefile',out,png]);assert.ok((await fs.stat(png+'.png')).size>2000);
 await page.locator('#sdDays').fill('1');assert.equal(await page.locator('#sdPdf').isEnabled(),false);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-v2'))),original);
 const backup=page.locator('#export');if(!await backup.isVisible())await page.locator('[data-tab="overview"]').click();
 const [b]=await Promise.all([page.waitForEvent('download'),backup.click()]);const file=out+'.json';await b.saveAs(file);assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')),original);
 assert.ok(network.every(u=>u.startsWith(root)||u.startsWith('blob:')),JSON.stringify(network));assert.deepEqual(errors,[]);
 await c.close();console.log('PASS '+viewport.width+': cached shell, real offline reload, log persistence, unchanged legacy records and backup, workshop segregation, capacity and rendered A4 PDF');
}assert.ok(all.every(x=>x.startsWith('GET ')),JSON.stringify(all));assert.ok(all.some(x=>x.endsWith('/production-planner/offline-shell')));}
finally{await browser.close();await fs.rm(temp,{recursive:true,force:true});await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
