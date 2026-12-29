import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const sw=readFileSync(new URL('../public/meditoos-sw.js',import.meta.url),'utf8')
function sandbox(online,{network=()=>{throw new Error('Offline')}, hasCache=true, hasSaved=true, expires=false}={}){
  const origin='https://meditoos.ir', events={}
  const fallback=new Response('offline page',{status:200}),savedView=new Response('saved view',{status:200})
  runInNewContext(sw,{URL,Response,AbortController,setTimeout:expires?()=>{throw new Error('Navigation must not impose an artificial deadline')}:setTimeout,clearTimeout,caches:{match:path=>Promise.resolve(hasCache&&path==='/offline'?fallback.clone():hasSaved&&path==='/saba-saved-production.html'?savedView.clone():undefined)},
    self:{location:{origin},navigator:{onLine:online},addEventListener:(type,fn)=>{events[type]=fn}},
    fetch:network})
  return (path,mode='navigate',method='GET')=>{
    let response
    events.fetch({request:{url:new URL(path,origin).toString(),mode,method},respondWith:p=>{response=p}})
    return response
  }
}
test('online home uses direct Chrome networking and does not wait on service worker',()=>{
  assert.equal(sandbox(true)('/'),undefined)
  assert.equal(sandbox(undefined)('/'),undefined)
  assert.equal(sandbox(true)('/?q=gown'),undefined)
})
test('actual offline home can still open the cached public fallback',async()=>{
  assert.equal(await (await sandbox(false)('/')).text(),'offline page')
})
test('offline worker does not intercept admin, authentication, customer data or survey writes',()=>{
  const send=sandbox(false)
  for(const path of ['/dashboard','/dashboard/imed-manager','/login','/api/orders','/production/register','/production/targets','/production/workshop-report?workshop=1','/production/calculator/'])assert.equal(send(path),undefined)
  assert.equal(send('/api/saba-daily-inbox','cors','POST'),undefined)
  assert.equal(send('https://example.test/'),undefined)
})

function installation(fetchAsset,{cacheFailure=false,expire=false}={}){
 const events={},writes=[];
 let advanced=0, signal, timeoutMs;
 runInNewContext(sw,{URL,Response,AbortController,
  setTimeout:(fn,delay)=>{timeoutMs=delay;if(expire)queueMicrotask(fn);return 1},
  clearTimeout:()=>{},
  caches:{open:async()=>{if(cacheFailure)throw new Error('Storage unavailable');return {put:async(path,response)=>writes.push([path,await response.text()])}}},
  self:{addEventListener:(type,fn)=>{events[type]=fn},skipWaiting:async()=>{advanced++}},
  fetch:(path,options)=>{signal=options.signal;assert.equal(options.credentials,'omit');assert.equal(options.cache,'reload');return fetchAsset(path)}
 });
 let installed;
 events.install({waitUntil:value=>{installed=value}});
 return async()=>{await installed;return {writes,advanced,aborted:signal?.aborted,timeoutMs}}
}
test('missing icon does not block the update or prevent saving healthy public assets',async()=>{
 const finish=installation(async(path)=>{
  if(path==='/meditoos-icon.png')throw new Error('Network failed');
  return new Response(path,{headers:{'content-type':path==='/offline'?'text/html':'application/json'}});
 });
 const result=await finish();
 assert.equal(result.advanced,1);
 assert.deepEqual(result.writes.sort(),[['/api/products','/api/products'],['/offline','/offline']]);
});
test('stalled asset fetches are aborted and do not leave the old worker in place',async()=>{
 const finish=installation(()=>new Promise(()=>{}),{expire:true});
 const result=await finish();
 assert.equal(result.advanced,1);
 assert.equal(result.aborted,true);
 assert.equal(result.timeoutMs,3000);
 assert.deepEqual(result.writes,[]);
});
test('cache storage failure cannot block worker activation',async()=>{
 const finish=installation(()=>{throw new Error('unexpected fetch')},{cacheFailure:true});
 assert.equal((await finish()).advanced,1);
});
test('unexpected response types are not written into the offline cache',async()=>{
 const finish=installation(async()=>new Response('error page',{headers:{'content-type':'text/plain'}}));
 assert.deepEqual((await finish()).writes,[]);
});

function catalogRequest(fetchCatalog,{cached,cacheWrite}={}){
 const events={},timers=new Map();let response,background,next=0;
 const live=new Response('["live"]',{headers:{'content-type':'application/json'}});
 runInNewContext(sw,{URL,Response,AbortController,
  setTimeout:(fn,delay)=>{timers.set(++next,{fn,delay});return next},clearTimeout:id=>timers.delete(id),
  caches:{open:async()=>({match:async()=>cached,put:cacheWrite||(()=>{})})},
  self:{location:{origin:'https://meditoos.ir'},addEventListener:(type,fn)=>{events[type]=fn}},
  fetch:(_request,options)=>{assert.equal(options.credentials,'omit');return fetchCatalog(live,options.signal)}
 });
 events.fetch({request:{url:'https://meditoos.ir/api/products',method:'GET'},respondWith:p=>{response=p},waitUntil:p=>{background=p}});
 return {response,background,hasTimer:delay=>[...timers.values()].some(t=>t.delay===delay),tick:delay=>{const t=[...timers.values()].find(x=>x.delay===delay);assert.ok(t);t.fn()}};
}
test('slow catalog shows the saved copy then updates it with the live response',async()=>{
 let finish, saved;
 const cached=new Response('["saved"]');
 const c=catalogRequest(live=>new Promise(resolve=>{finish=()=>resolve(live)}),{cached,cacheWrite:async(_,r)=>{saved=await r.text()}});
 c.tick(2500);
 assert.equal(await (await c.response).text(),'["saved"]');
 finish();await c.background;assert.equal(saved,'["live"]');
});
test('first visit keeps waiting for a real response if no catalog is saved',async()=>{
 let finish;
 const c=catalogRequest(live=>new Promise(resolve=>{finish=()=>resolve(live)}));
 c.tick(2500);
 await Promise.resolve();finish();
 assert.equal(await (await c.response).text(),'["live"]');
});
test('live catalog is returned even if saving takes longer',async()=>{
 let done;
 const c=catalogRequest(async live=>live,{cacheWrite:()=>new Promise(resolve=>{done=resolve})});
 assert.equal(await (await c.response).text(),'["live"]');
 done();await c.background;
});


test('a stale offline flag cannot block a recovered homepage connection',async()=>{
 const fresh=await sandbox(false,{network:async()=>new Response('fresh page')})('/')
 assert.equal(await fresh.text(),'fresh page')
})
test('a slow recovered homepage is not aborted when Android reports offline',async()=>{
 let resolveNetwork, options;
 const pending=sandbox(false,{network:(_,opts)=>{options=opts;return new Promise(resolve=>{resolveNetwork=resolve})},expires:true})('/')
 await Promise.resolve();
 assert.equal(options.cache,'no-store');
 assert.equal(options.signal,undefined);
 resolveNetwork(new Response('recovered after a long network delay'));
 assert.equal(await (await pending).text(),'recovered after a long network delay');
})
test('genuine navigation network failure still opens the local fallback',async()=>{
 const fallback=await sandbox(false,{network:()=>Promise.reject(new TypeError('Failed to fetch'))})('/')
 assert.equal(await fallback.text(),'offline page')
})
test('no cached offline document still yields a readable retry page',async()=>{
 const fallback=await sandbox(false,{hasCache:false})('/')
 assert.equal(fallback.status,503)
 assert.match(await fallback.text(),/تلاش دوباره/)
})
test('a redirected document is not trusted as the canonical offline page',async()=>{
 const finish=installation(async(path)=>path==='/offline'?{ok:true,redirected:true,headers:new Headers({'content-type':'text/html'})}:new Response('wrong'))
 assert.deepEqual((await finish()).writes,[])
})

test('cold catalog does not have artificial eight-second abort; late successful response still works',async()=>{
 let finish,signal
 const c=catalogRequest((live,s)=>{signal=s;return new Promise(resolve=>{finish=()=>resolve(live)})})
 c.tick(2500)
 for(let i=0;i<8;i++)await Promise.resolve()
 assert.equal(c.hasTimer(8000),false);assert.equal(signal.aborted,false)
 finish();assert.equal(await (await c.response).text(),'["live"]')
})
test('warm catalog retains bounded background refresh when a copy exists',async()=>{
 let signal
 const c=catalogRequest((_,s)=>{signal=s;return new Promise((resolve,reject)=>s.addEventListener('abort',()=>reject(Error('aborted'))))},{cached:new Response('["saved"]')})
 c.tick(2500)
 assert.equal(await (await c.response).text(),'["saved"]')
 assert.equal(c.hasTimer(8000),true)
 c.tick(8000);await c.background;assert.equal(signal.aborted,true)
})

test('saved production navigation is network first, only exact viewers fall back on genuine connection failure',async()=>{
 const offline=sandbox(false)
 for(const route of ['/production','/production?workshop=1','/dashboard/production/','/production/reports?month=all','/surveys?workshop=1'])assert.equal(await (await offline(route)).text(),'saved view')
 const returned=await sandbox(false,{network:()=>Promise.resolve(new Response('live private response',{status:200}))})('/production/reports')
 assert.equal(await returned.text(),'live private response')
 const refused=await sandbox(false,{network:()=>Promise.resolve(new Response('access denied',{status:403}))})('/production/reports')
 assert.equal(refused.status,403);assert.equal(await refused.text(),'access denied')
 assert.equal(offline('/production/workshop-report'),undefined)
 assert.equal(offline('/api/planning/saba-report-history','cors'),undefined)
 assert.equal(offline('/production/reports','navigate','POST'),undefined)
 const empty=await sandbox(false,{hasSaved:false})('/production')
 assert.equal(empty.status,503);assert.match(await empty.text(),/نسخه ذخیره‌شده موجود نیست/)
})
