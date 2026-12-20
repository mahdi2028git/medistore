const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{chromium}=require('playwright');
const pkg='ir.saba.productioncalculator.test',activity=pkg+'/ir.saba.productioncalculator.MainActivity',adb=(...a)=>execFileSync('adb',a,{encoding:'utf8'}).trim();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function retry(fn){let e;for(let i=0;i<35;i++){try{return await fn()}catch(err){e=err;await delay(400)}}throw e;}
async function start(clear){
 if(clear)adb('shell','pm','clear',pkg);
 adb('shell','am','start','-W','-n',activity);
 const pid=await retry(()=>{const found=adb('shell','pidof',pkg);assert.ok(found);return found});
 await retry(()=>{adb('forward','tcp:9333','localabstract:webview_devtools_remote_'+pid);});
 const browser=await retry(()=>chromium.connectOverCDP('http://127.0.0.1:9333'));
 const pages=browser.contexts()[0].pages();
 assert.equal(pages.length,1);
 return {browser,page:pages[0]};
}
(async()=>{
 adb('shell','cmd','connectivity','airplane-mode','enable');adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
 assert.equal(adb('shell','settings','get','global','airplane_mode_on'),'1');
 let {browser,page}=await start(true);
 await page.waitForLoadState('domcontentloaded');
 await page.evaluate(()=>{
  const f=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric'}).formatToParts(new Date());
  const month=f.find(x=>x.type==='year').value+'/'+f.find(x=>x.type==='month').value.padStart(2,'0'), product='گان جراح';
  localStorage.setItem('saba-capacity-daily-v2',JSON.stringify({people:[{id:'a',name:'آزمایشی'}],skills:[{workshop:'1',product,op:'pack',qty:200,observed:1,rate:200,members:['a']}],months:{[month]:{days:10,orders:[{id:'fake',workshop:'1',product,qty:30,cut:30,route:['cut','pack'],priority:2}],attendance:{a:8},machines:{}}},futureMetadata:'preserve'}));
 });
 await page.goto('file:///android_asset/index.html?view=monthly');
 assert.equal(await page.evaluate(()=>window.sabaNativeShareAvailable),true);
 await page.locator('#ddWho').fill('a');await page.locator('#ddP').selectOption({label:'گان جراح'});await page.locator('#ddOp').selectOption('pack');await page.locator('#ddQty').fill('180');await page.locator('#ddSave').click();
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);
 adb('shell','am','force-stop',pkg);await browser.close().catch(()=>{});
 ({browser,page}=await start(false));await page.waitForLoadState('domcontentloaded');await page.goto('file:///android_asset/index.html?view=monthly');
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-capacity-daily-v2')).futureMetadata),'preserve');
 await page.locator('#ddP').selectOption({label:'گان جراح'});await page.locator('#ddDays').fill('2');await page.locator('#ddOrderQty').fill('40');await page.locator('#ddOrderCut').fill('40');await page.locator('#ddOrder').click();
 assert.match(await page.locator('#ddReport').innerText(),/قابل تحویل: ۴۰/);
 await page.locator('#ddPdf').click();
 const saved=await retry(()=>{const files=adb('shell','run-as',pkg,'find','cache','-name','*.pdf');const f=files.split('\n').filter(x=>/^cache\/[A-Za-z0-9._/-]+\.pdf$/.test(x)).at(0);assert.ok(f);return f});
 const bytes=execFileSync('adb',['exec-out','run-as',pkg,'cat',saved]);
 const target=path.join(os.tmpdir(),'saba-android-native-share.pdf');await fs.writeFile(target,bytes);try{const info=execFileSync('pdfinfo',[target],{encoding:'utf8'});assert.match(info,/^Pages:\s+1\s*$/m);assert.match(info,/^Page size:\s+595 x 842 pts(?: \(A4\))?\s*$/m);}finally{await fs.rm(target,{force:true})}
 await retry(()=>assert.match(adb('shell','dumpsys','activity','activities'),/mResumedActivity:.*(?:Chooser|IntentResolver)|topResumedActivity=.*(?:Chooser|IntentResolver)/i));
 await browser.close().catch(()=>{});
 console.log('PASS Android airplane mode: cold launch, daily save, persisted restart, estimate, PDF written and system chooser shown');
})().catch(e=>{console.error(e);process.exitCode=1});
