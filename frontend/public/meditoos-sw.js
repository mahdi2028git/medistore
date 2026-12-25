// Refresh the improved inline name-search offline shell on install, preserving existing cache data.
const CACHE='meditoos-public-offline-v1';
const FALLBACK='/offline';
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
  // A cold catalog has no usable fallback. Do not invent a network deadline.
  // When a saved copy exists, cap only the background refresh.
  let hard,finished=false;
  saved.then(copy=>{if(copy&&!finished)hard=setTimeout(()=>controller.abort(),8000)}).catch(()=>{});
  const network=Promise.resolve().then(()=>fetch(r,{credentials:'omit',signal:controller.signal})).catch(()=>undefined).finally(()=>{finished=true;if(hard!==undefined)clearTimeout(hard)});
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
 // Online and private navigations still use the browser directly. An offline
 // flag can briefly be stale after switching between Wi-Fi and mobile data.
 if(r.mode==='navigate'&&u.pathname==='/'&&!u.search&&self.navigator.onLine===false){
  event.respondWith((async()=>{
   // Do not impose a separate navigation deadline. Android can report a stale
   // offline flag during a working but slow connection. A genuine browser
   // network failure, not elapsed time, is the signal to open the offline page.
   const live=await Promise.resolve().then(()=>fetch(r,{cache:'no-store'})).catch(()=>undefined);
   if(live)return live;
   const cached=await Promise.resolve().then(()=>caches.match(FALLBACK)).catch(()=>undefined);
   return cached||new Response('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>مدیتوس | اتصال قطع است</title><h1>اتصال به مدیتوس برقرار نشد</h1><p>اینترنت را بررسی کنید و دوباره صفحه را باز کنید.</p><a href="/">تلاش دوباره</a></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  })());
 }
 // Never cache login, customer orders, private dashboard or IMED responses.
});
