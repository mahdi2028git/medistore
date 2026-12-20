const assert=require('node:assert/strict'), fs=require('node:fs/promises'), os=require('node:os'), path=require('node:path'), {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const html=await fs.readFile(path.join(__dirname,'../app/src/main/assets/index.html'),'utf8');
 const browser=await chromium.launch();const dir=await fs.mkdtemp(path.join(os.tmpdir(),'saba-report-qa-'));
 try{
 for(const [name,viewport] of Object.entries({mobile:{width:390,height:844},desktop:{width:1440,height:1000}})){
 const context=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
 const page=await context.newPage(), errors=[];
 page.on('pageerror', e=>errors.push(String(e)));
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='saba-demo.test'&&r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort());
 await page.addInitScript(()=>{
   if(localStorage.getItem('saba-capacity-daily-v2'))return;
   const f=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric'}).formatToParts(new Date());
   const m=f.find(x=>x.type==='year').value+'/'+f.find(x=>x.type==='month').value.padStart(2,'0');
   const p='گان جراح';
   const skills=[{workshop:'1',product:p,op:'pack',qty:200,observed:1,rate:200,members:['a']}];
   const orders=[{id:'d',workshop:'1',product:p,qty:30,cut:30,route:['cut','pack'],priority:2}];
   localStorage.setItem('saba-capacity-daily-v2',JSON.stringify({people:[{id:'a',name:'آزمایشی'}],skills,months:{[m]:{days:10,orders,attendance:{a:8},machines:{}}},futureMetadata:'preserve'}));
 });
 await page.goto('https://saba-demo.test/?view=monthly');
 assert.equal(await page.evaluate(()=>window.sabaNativeShareAvailable),false);
 await page.locator('#ddWho').fill('a');
 await page.locator('#ddP').selectOption({label:'گان جراح'});
 await page.locator('#ddOp').selectOption('pack');
 await page.locator('#ddQty').fill('180');
 await page.locator('#ddSave').click();
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);
 await page.reload();
 await page.locator('#ddWho').fill('a');
 await page.locator('#ddW').selectOption('2');
 assert.match(await page.locator('#ddRows').innerText(),/هنوز/);
 await page.locator('#ddW').selectOption('1');
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);
 await page.getByText('ورود اکسل یا CSV روزانه',{exact:true}).click();
 await page.locator('#ddFile').setInputFiles({name:'one.csv',mimeType:'text/csv',buffer:Buffer.from('کد نفر,کالا,عملیات,تعداد سالم,شرایط\n a,گان جراح,بسته‌بندی,160,عادی\n','utf8')});
 await page.locator('#ddApply').click();
 assert.match(await page.locator('#ddRows').innerText(),/۱۶۰/);
 assert.equal(await page.locator('#ddRows tbody tr').count(),1);
 const store=await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-capacity-daily-v2')));
 assert.equal(store.futureMetadata,'preserve');
 assert.equal(Object.values(store.months)[0].orders[0].qty,30);
 await page.locator('#ddP').selectOption({label:'گان جراح'});
 await page.locator('#ddDays').fill('2');
 await page.locator('#ddOrderQty').fill('40');
 await page.locator('#ddOrderCut').fill('40');
 await page.locator('#ddOrder').click();
 assert.match(await page.locator('#ddReport').innerText(),/قابل تحویل: ۴۰/);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ddPdf').click()]);
 const out=path.join(dir,name+'.pdf');
 await download.saveAs(out);
 const pdf=await fs.readFile(out);assert.match(pdf.subarray(0,20).toString(),/%PDF-1.4/);
 const info=execFileSync('pdfinfo',[out],{encoding:'utf8'});
 assert.match(info,/^Pages:\s+1\s*$/m);
 assert.match(info,/^Page size:\s+595 x 842 pts(?: \(A4\))?\s*$/m);
 const render=path.join(dir,name+'-render');
 execFileSync('pdftoppm',['-r','35','-png','-singlefile',out,render]);
 assert.ok((await fs.stat(render+'.png')).size>2000);
 await page.locator('#ddDays').fill('1');
 assert.equal(await page.locator('#ddPdf').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS '+name+' Chromium: save/reload, workshop isolation, CSV update, original records retained, one-page A4 PDF generation and render, stale report invalidation');
 await context.close();
 }
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
