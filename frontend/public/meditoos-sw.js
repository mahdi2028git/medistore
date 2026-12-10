const CACHE='meditoos-public-offline-v1';
const FALLBACK='/offline.html';
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll([FALLBACK,'/meditoos-icon.png']);try{const r=await fetch('/api/products',{credentials:'omit'});if(r.ok&&r.headers.get('content-type')?.includes('application/json'))await cache.put('/api/products',r)}catch{}await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(u.pathname==='/api/products'&&!u.search){event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const net=await fetch(r,{credentials:'omit'});if(net.ok&&net.headers.get('content-type')?.includes('application/json')){await cache.put('/api/products',net.clone());return net}const saved=await cache.match('/api/products');return saved||net}catch{const saved=await cache.match('/api/products');return saved||new Response('[]',{status:503,headers:{'content-type':'application/json'}})}})());return}
 if(u.pathname===FALLBACK||u.pathname==='/meditoos-icon.png'){event.respondWith(caches.open(CACHE).then(async c=>await c.match(u.pathname)||fetch(r)));return}
 if(r.mode==='navigate'&&u.pathname==='/'&&!u.search){event.respondWith((async()=>{try{const response=await fetch(r);if(response.status<500)return response}catch{}return (await caches.match(FALLBACK))||new Response('Offline',{status:503})})());}
 // Never cache login, customer orders, private dashboard or IMED responses.
});
