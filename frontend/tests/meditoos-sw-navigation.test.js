import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const sw=readFileSync(new URL('../public/meditoos-sw.js',import.meta.url),'utf8')
function sandbox(online){
  const origin='https://meditoos.ir', events={}
  const fallback=new Response('offline page',{status:200})
  runInNewContext(sw,{URL,Response,caches:{match:path=>Promise.resolve(path==='/offline.html'?fallback:undefined)},
    self:{location:{origin},navigator:{onLine:online},addEventListener:(type,fn)=>{events[type]=fn}},
    fetch:()=>{throw new Error('Online navigation must use the browser directly.')}})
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
  for(const path of ['/dashboard','/dashboard/imed-manager','/login','/api/orders','/surveys?workshop=1'])assert.equal(send(path),undefined)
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
  return new Response(path,{headers:{'content-type':path==='/offline.html'?'text/html':'application/json'}});
 });
 const result=await finish();
 assert.equal(result.advanced,1);
 assert.deepEqual(result.writes.sort(),[['/api/products','/api/products'],['/offline.html','/offline.html']]);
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
