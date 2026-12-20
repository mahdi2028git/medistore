const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const pkg='ir.saba.productioncalculator.test',activity=pkg+'/ir.saba.productioncalculator.MainActivity',adb=(...a)=>execFileSync('adb',a,{encoding:'utf8'}).trim();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function retry(fn){let e;for(let i=0;i<35;i++){try{return await fn()}catch(err){e=err;await delay(400)}}throw e;}
async function start(clear){
 if(clear)adb('shell','pm','clear',pkg);
 adb('shell','am','start','-W','-n',activity);
 const pid=await retry(()=>{const found=adb('shell','pidof',pkg);assert.ok(found);return found});
 await retry(()=>{adb('forward','tcp:9333','localabstract:webview_devtools_remote_'+pid);});
 const target=await retry(async()=>{const r=await fetch('http://127.0.0.1:9333/json/list');assert.ok(r.ok);const t=(await r.json()).find(t=>t.type==='page');assert.ok(t?.webSocketDebuggerUrl);return t});
 const socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 let seq=0,pending=new Map();
 socket.addEventListener('message',e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(!p)return;pending.delete(x.id);if(x.error)p.reject(Error(x.error.message));else p.resolve(x.result)});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},5000);pending.set(id,{resolve:x=>{clearTimeout(timeout);resolve(x)},reject:e=>{clearTimeout(timeout);reject(e)}});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async fn=>{const r=await send('Runtime.evaluate',{expression:'('+fn+')()',returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const call=async (fn,...args)=>evaluate('()=>('+fn.toString()+')(...'+JSON.stringify(args)+')');
 const locator=sel=>({
   fill:v=>call((id,v)=>{const e=document.querySelector(id);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},sel,v),
   selectOption:v=>call((id,v)=>{const e=document.querySelector(id);e.value=typeof v==='string'?v:[...e.options].find(x=>x.text===v.label).value;e.dispatchEvent(new Event('change',{bubbles:true}));},sel,v),
   innerText:()=>call(id=>document.querySelector(id).innerText,sel),
   click:async()=>{const a=await call(id=>{const e=document.querySelector(id);e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},sel);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...a});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...a});}
 });
 const page={evaluate, locator, waitForLoadState:()=>retry(async()=>assert.match(await evaluate(()=>document.readyState),/interactive|complete/)),goto:async url=>{await send('Page.navigate',{url});await retry(async()=>assert.equal(await evaluate(()=>document.location.href),url));await retry(async()=>assert.ok(await evaluate(()=>document.querySelector('#ddWho')?.id)));}};
 return {browser:{close:async()=>socket.close()},page};
}
(async()=>{
 adb('shell','cmd','connectivity','airplane-mode','enable');adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
 assert.equal(adb('shell','settings','get','global','airplane_mode_on'),'1');
 let {browser,page}=await start(true);
 await page.waitForLoadState('domcontentloaded');
 await retry(async()=>assert.match(await page.evaluate(()=>location.href),/^file:\/\/\/android_asset\/index\.html/));
 console.log('Android QA: offline home opened');
 await page.evaluate(()=>{
  const f=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric'}).formatToParts(new Date());
  const month=f.find(x=>x.type==='year').value+'/'+f.find(x=>x.type==='month').value.padStart(2,'0'), product='گان جراح';
  localStorage.setItem('saba-capacity-daily-v2',JSON.stringify({people:[{id:'a',name:'آزمایشی'}],skills:[{workshop:'1',product,op:'pack',qty:200,observed:1,rate:200,members:['a']}],months:{[month]:{days:10,orders:[{id:'fake',workshop:'1',product,qty:30,cut:30,route:['cut','pack'],priority:2}],attendance:{a:8},machines:{}}},futureMetadata:'preserve'}));
 });
 await page.goto('file:///android_asset/index.html?view=monthly');
 assert.equal(await page.evaluate(()=>window.sabaNativeShareAvailable),true);
 await page.locator('#ddWho').fill('a');await page.locator('#ddP').selectOption({label:'گان جراح'});await page.locator('#ddOp').selectOption('pack');await page.locator('#ddQty').fill('180');await page.locator('#ddSave').click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-capacity-daily-v2'))?.dailyLog?.[0]?.qty),180,'Daily log persisted when the app process restarted');
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);console.log('Android QA: daily entry visible after restart');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-capacity-daily-v2')).dailyLog[0].qty),180);
 adb('shell','input','keyevent','KEYCODE_HOME');
 await delay(6500); // Keep the process alive through WebView’s deferred disk flush after a normal background.
 adb('shell','am','force-stop',pkg);await browser.close().catch(()=>{});
 ({browser,page}=await start(false));await page.waitForLoadState('domcontentloaded');await page.goto('file:///android_asset/index.html?view=monthly');
 assert.match(await page.locator('#ddRows').innerText(),/۱۸۰/);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saba-capacity-daily-v2')).futureMetadata),'preserve');
 await page.locator('#ddP').selectOption({label:'گان جراح'});await page.locator('#ddDays').fill('2');await page.locator('#ddOrderQty').fill('40');await page.locator('#ddOrderCut').fill('40');await page.locator('#ddOrder').click();
 assert.match(await page.locator('#ddReport').innerText(),/قابل تحویل: ۴۰/);
 await page.locator('#ddPdf').click();console.log('Android QA: tapped native PDF action');
 const saved=await retry(()=>{const files=adb('shell','run-as',pkg,'find','cache','-name','*.pdf');const f=files.split('\n').filter(x=>/^cache\/[A-Za-z0-9._/-]+\.pdf$/.test(x)).at(0);assert.ok(f);return f});
 const bytes=execFileSync('adb',['exec-out','run-as',pkg,'cat',saved]);
 const target=path.join(os.tmpdir(),'saba-android-native-share.pdf');await fs.writeFile(target,bytes);try{const info=execFileSync('pdfinfo',[target],{encoding:'utf8'});assert.match(info,/^Pages:\s+1\s*$/m);assert.match(info,/^Page size:\s+595 x 842 pts(?: \(A4\))?\s*$/m);}finally{await fs.rm(target,{force:true})}
 await retry(()=>assert.match(adb('shell','dumpsys','activity','activities'),/mResumedActivity:.*(?:Chooser|IntentResolver)|topResumedActivity=.*(?:Chooser|IntentResolver)/i));
 await browser.close().catch(()=>{});
 console.log('PASS Android airplane mode: cold launch, daily save, persisted restart, estimate, PDF written and system chooser shown');
})().catch(e=>{console.error(e);process.exit(1)});
