const CACHE='meditoos-public-offline-v1';
const FALLBACK='/offline.html';
// A failed or slow public asset must not pin existing browsers to the old worker.
const WARMUP_LIMIT_MS=3000;
async function warmPublicCache(cache,signal){
 const assets=[[FALLBACK,'text/html'],['/meditoos-icon.png','image/png'],['/api/products','application/json']];
 await Promise.allSettled(assets.map(async ([path,type])=>{
  const response=await fetch(path,{credentials:'omit',cache:'reload',signal});
  if(response.ok&&!response.redirected&&response.headers.get('content-type')?.includes(type))await cache.put(path,response);
 }));
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const controller=new AbortController();
 let timer;
 try{
  const timeLimit=new Promise(resolve=>{
   timer=setTimeout(()=>{controller.abort();resolve()},WARMUP_LIMIT_MS);
  });
  const warming=caches.open(CACHE).then(cache=>warmPublicCache(cache,controller.signal)).catch(()=>{});
  await Promise.race([warming,timeLimit]);
 }finally{clearTimeout(timer)}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(u.pathname==='/api/products'&&!u.search){
  const key='/api/products';
  const cache=Promise.resolve().then(()=>caches.open(CACHE)).catch(()=>null);
  const saved=cache.then(c=>c?.match(key)).catch(()=>undefined);
  const isCatalog=res=>res?.ok&&!res.redirected&&res.headers.get('content-type')?.includes('application/json');
  const controller=new AbortController();
  const hard=setTimeout(()=>controller.abort(),8000);
  const network=Promise.resolve().then(()=>fetch(r,{credentials:'omit',signal:controller.signal})).catch(()=>undefined).finally(()=>clearTimeout(hard));
  // Save a fresh reply in the background without delaying the response to the page.
  event.waitUntil(network.then(response=>{
   if(!isCatalog(response))return;
   const copy=response.clone();
   return cache.then(c=>c?.put(key,copy)).catch(()=>{});
  }));
  event.respondWith((async()=>{
   let timer;
   try{
    const first=await Promise.race([network,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500)})]);
    if(isCatalog(first))return first;
    const fallback=await saved;
    if(fallback)return fallback;
    // A first visit has no saved catalog; let the live request finish.
    const response=first===null?await network:first;
    return response||new Response('[]',{status:503,headers:{'content-type':'application/json'}});
   }finally{clearTimeout(timer)}
  })());
  return;
 }
 if(u.pathname===FALLBACK||u.pathname==='/meditoos-icon.png'){event.respondWith(caches.open(CACHE).then(async c=>await c.match(u.pathname)||fetch(r)));return}
 // Let browsers perform online page navigations directly (including on Wi-Fi).
 // Only show the cached public fallback when the browser reports no network.
 if(r.mode==='navigate'&&u.pathname==='/'&&!u.search&&self.navigator.onLine===false){
  event.respondWith(caches.match(FALLBACK).then(saved=>saved||new Response('Offline',{status:503})));
 }
 // Never cache login, customer orders, private dashboard or IMED responses.
});
