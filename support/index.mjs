const sections=['تولیدیار صبا','فروشگاه مدیتوس','پنل مدیریت','لیبل و ثبت کالا','سایر بخش‌ها']
const states={new:'جدید',review:'در حال بررسی',done:'انجام‌شده',closed:'بسته‌شده'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const back='<a href="/">فروشگاه مدیتوس</a> · <a href="/dashboard/saba-production-planner/#calc">تولیدیار صبا</a>'
function page(title,body,status=200){
 return new Response(`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | مدیتوس</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f3f7f7;color:#17364a;font:16px/1.95 Tahoma,Arial,sans-serif}main{max-width:680px;margin:auto;padding:26px 15px}header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}strong{font-size:21px;color:#086760}a{color:#086760;text-decoration:underline;text-underline-offset:4px}article{background:white;border:1px solid #dbe6e7;border-radius:20px;padding:clamp(16px,4vw,32px);margin:14px 0;box-shadow:0 6px 24px #15334a08}h1{font-size:24px;margin:0}p{margin:6px 0 16px;overflow-wrap:anywhere;white-space:pre-wrap}label{display:block;font-weight:bold;margin:16px 0 5px}textarea,select,button{font:inherit;width:100%;border:1px solid #9fb6bf;padding:10px;border-radius:11px;background:white;color:inherit}textarea{resize:vertical;min-height:145px}button{background:#076c65;color:white;font-weight:bold;border:0;cursor:pointer;margin-top:15px}button:hover{background:#07564f}small,footer{font-size:14px;color:#526979}footer{text-align:center}nav{display:flex;flex-wrap:wrap;gap:8px}bdi{font-family:monospace}aside{background:#e5f6ef;padding:12px;border-radius:12px}
.todo-heading{margin:0 0 16px}.todo-heading p{color:#607982;font-size:14px}.back-link{display:inline-block;font-size:13px;margin-bottom:12px}.todo-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:16px 0}.action{display:flex;align-items:center;justify-content:center;text-align:center;padding:10px 12px;min-height:44px;background:white;border:1px solid #d5e5e3;border-radius:10px;font-size:14px;color:#086760;text-decoration:none}.action.primary{background:#076c65;color:white;border-color:#076c65}.todo-filters{display:flex;gap:6px;flex-wrap:wrap;padding:6px 0 8px}.filter-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid #d9e7e5;background:white;border-radius:9px;font-size:13px;text-decoration:none;color:#365561}.filter-chip span{font-size:12px;min-width:16px;text-align:center}.filter-chip.selected{background:#e2f2ef;border-color:#98cdc4;color:#086760;font-weight:bold}.ticket{padding:18px;border-radius:14px;box-shadow:none}.ticket-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.ticket-head strong{font-size:17px}.ticket-state{border-radius:8px;background:#eef3f4;color:#526979;padding:3px 8px;font-size:12px;white-space:nowrap}.state-new{background:#e5f6ef;color:#076c65}.ticket-meta{display:block;font-size:12px;margin:5px 0 12px}.ticket-message{margin:12px 0 18px;font-size:15px;line-height:1.9}.ticket-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding-top:12px;border-top:1px solid #e5ecee}.ticket-form select,.ticket-form button{font-size:13px;min-height:42px;padding:7px 12px;margin:0}.pagination{margin:16px 0}.empty-tickets{text-align:center;color:#607982}.todo-heading a:focus-visible,.todo-filters a:focus-visible,.ticket button:focus-visible{outline:2px solid #087b75;outline-offset:3px}@media(max-width:400px){.action{padding:8px 6px;font-size:12px}.ticket{padding:13px}.ticket-head strong{font-size:15px}.ticket-form{grid-template-columns:1fr}.filter-chip{font-size:12px;padding:6px 8px}}
.todo-tools{margin:8px 0 16px}.todo-tools summary{cursor:pointer;color:#526979;font-size:13px}.todo-tools .todo-actions{margin-top:8px}.todo-actions{grid-template-columns:repeat(3,minmax(0,1fr))}.todo-tools .todo-actions{grid-template-columns:1fr}.action{overflow-wrap:anywhere;line-height:1.55}.ticket-message{background:#f5f8f8;padding:12px;border-radius:9px}header{gap:10px;flex-wrap:wrap}footer{margin-top:20px;padding-top:12px;border-top:1px solid #dbe6e7}@media(max-width:520px){.todo-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.todo-actions>.action:last-child:nth-child(odd){grid-column:1/-1}.todo-tools .todo-actions{grid-template-columns:1fr}}
.todo-heading{background:#fff;border:1px solid #dfe8e8;border-radius:20px;padding:22px;margin-bottom:24px}.todo-top,.todo-hero{display:flex;align-items:center;justify-content:space-between;gap:12px}.todo-top{margin-bottom:20px}.todo-top .back-link{margin:0;text-decoration:none}.todo-top .action{min-height:36px;font-size:12px}.todo-hero{padding:10px 0 16px}.todo-hero h1{font-size:clamp(23px,5vw,30px);line-height:1.55}.todo-hero p{margin:6px 0 0}.todo-hero small{color:#087b75;font-size:12px;font-weight:bold}.todo-hero .primary{white-space:nowrap;min-width:120px}.todo-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 18px}.todo-stats a{display:flex;flex-direction:column;gap:1px;padding:12px 10px;border:1px solid #dce8e7;border-radius:12px;text-align:right;background:#f7faf9;text-decoration:none}.todo-stats a:first-child{background:#e8f4f0;border-color:#cfe6df}.todo-stats small{font-size:12px;color:#526979}.todo-stats strong{font-size:25px;line-height:1.5;color:#17364a}.todo-heading .todo-actions{grid-template-columns:repeat(2,minmax(0,1fr));margin:0}.inbox-title{display:flex;justify-content:space-between;align-items:center;font-size:19px;margin:0 0 8px}.inbox-title small{font-weight:normal;font-size:13px}.todo-filters{margin-bottom:10px}.filter-chip{min-height:38px}.ticket{border-radius:16px}.ticket-message{margin:14px 0}.todo-stats a:hover,.action:hover,.filter-chip:hover{background:#edf5f3}.action.primary:hover{background:#07564f;color:white}.todo-heading a:focus-visible{outline:2px solid #087b75;outline-offset:3px}.ticket-form select{min-width:0}.ticket-form button{white-space:nowrap}footer a{text-decoration:none}footer a:hover{color:#07564f}@media(max-width:520px){.todo-heading{padding:14px;border-radius:15px}.todo-hero{align-items:flex-start;flex-direction:column}.todo-hero .primary{width:100%}.todo-stats{gap:6px}.todo-stats a{padding:9px 7px}.todo-stats small{font-size:11px}.todo-stats strong{font-size:22px}.todo-heading .todo-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.todo-heading .todo-actions>.action:last-child{grid-column:auto}}
</style>
<main><header><strong>مدیتوس</strong><a href="/contact">تماس با پشتیبانی</a></header>${body}<footer>${back}</footer></main></html>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin'}})
}
function form(saba,error='',message='',area=''){
 return page('پیشنهاد به تیم توسعه',`<article><h1>پیشنهاد به تیم توسعه</h1><p>کدام بخش را تغییر دهیم؟ پیشنهاد شما بدون نیاز به ورود برای بررسی ثبت می‌شود.</p>${error?'<aside role="alert">'+error+'</aside>':''}
<form method="post" action="/contact"><label for="area">بخش موردنظر</label><select name="area" id="area" required><option value="">انتخاب بخش</option>${sections.map((s,i)=>'<option '+((area?area===s:saba&&i===0)?'selected':'')+'>'+s+'</option>').join('')}</select>
<label for="message">شرح تغییر پیشنهادی</label><textarea name="message" id="message" minlength="5" maxlength="2000" required placeholder="مثلاً در تنظیمات کارگاه، تعداد چرخ‌های فعال کنار نام هر دستگاه نمایش داده شود.">${esc(message)}</textarea>
<input type="hidden" name="key" value="${crypto.randomUUID()}"><label><input type="checkbox" name="public_todo" value="1"> انتشار متن پیشنهاد در فهرست عمومی توسعه</label><button>ثبت پیشنهاد</button></form></article>`,error?400:200)
}
async function admin(req,env){
 const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)imed_session=([-_a-zA-Z0-9]{20,256})(?:;|$)/)?.[1]
 if(!token)return false
 const r=await env.IMED_MANAGER.fetch(new Request('https://imed-manager-site.mahdigithub28.workers.dev/api/session',{headers:{cookie:'imed_session='+token},redirect:'manual'}))
 return r.ok&&(await r.json()).role==='admin'
}
const valid=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)

const PUSH_SW="self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));\nself.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));\nself.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('مدیتوس | پیام جدید پشتیبانی',{body:'برای مشاهده پیام‌ها وارد پنل مدیریت شوید.',tag:'meditoos-support',renotify:true,data:{url:'/contact/todo'}})));\nself.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const url=new URL('/contact/todo',self.location.origin).href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const c=clients.find(x=>x.url===url);if(c)return c.focus();return self.clients.openWindow(url)})())});\n"
const PUSH_CLIENT="(async()=>{\nconst status=document.querySelector('#push-status'), enable=document.querySelector('#push-enable'),disable=document.querySelector('#push-disable'),test=document.querySelector('#push-test');\nconst tell=x=>status.textContent=x;\nconst request=async(action,endpoint)=>{const r=await fetch('/contact/push-api',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,endpoint})});if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}return r.json()};\nif(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){tell('این مرورگر اعلان را پشتیبانی نمی‌کند.');return}\ntry{\nconst reg=await navigator.serviceWorker.register('/contact/push-sw.js',{scope:'/contact/'});\nawait navigator.serviceWorker.ready;\nconst refresh=async()=>{const sub=await reg.pushManager.getSubscription();enable.disabled=false;disable.disabled=!sub;test.disabled=!sub;tell(sub?'اشتراک اعلان این دستگاه برقرار است.':'اعلان این دستگاه هنوز فعال نشده است.')};\nenable.onclick=async()=>{let stage='مجوز مرورگر';enable.disabled=true;test.disabled=true;try{if(await Notification.requestPermission()!=='granted'){tell('مجوز اعلان مرورگر داده نشد.');return}stage='دریافت تنظیمات اعلان';tell('در حال دریافت تنظیمات اعلان…');const r=await fetch('/contact/push-api',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const {key}=await r.json();const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),x=>x.charCodeAt(0));stage='ثبت اشتراک در سرویس اعلان مرورگر';tell('در حال ثبت اشتراک دستگاه…');let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});stage='ثبت دستگاه در مدیتوس';await request('subscribe',sub.endpoint);await refresh();tell('اعلان روی این دستگاه فعال شد.')}catch(e){const code=/^HTTP [45][0-9]{2}$/.test(e.message)?'ارتباط با سامانه برقرار نشد':({AbortError:'عدم ارتباط با سرویس اعلان',NotAllowedError:'مجوز داده نشد',InvalidStateError:'اشتراک قبلی ناسازگار است',NotSupportedError:'مرورگر پشتیبانی نمی‌کند'}[e.name]||'خطای ثبت اشتراک');tell('فعال‌سازی انجام نشد — '+stage+' ('+code+').');}finally{enable.disabled=false}};\ndisable.onclick=async()=>{try{const sub=await reg.pushManager.getSubscription();if(sub){await request('unsubscribe',sub.endpoint);await sub.unsubscribe()}await refresh()}catch{tell('غیرفعال‌سازی کامل نشد. دوباره تلاش کنید.')}};\ntest.onclick=async()=>{try{const sub=await reg.pushManager.getSubscription();if(!sub)return;const r=await request('test',sub.endpoint);tell(r.accepted?'درخواست اعلان آزمایشی ارسال شد. اعلان دستگاه را بررسی کنید.':r.status===404||r.status===410?'اشتراک دستگاه منقضی شده است. اعلان را غیرفعال و دوباره فعال کنید.':r.status===0?'ارتباط سرور با سرویس اعلان برقرار نشد.':r.status>=300&&r.status<400?'سرویس اعلان تغییر مسیر نامعتبر داد.':'سرویس اعلان درخواست را نپذیرفت. دوباره تلاش کنید.')}catch(e){tell(e.status===429?'لطفاً حداقل یک دقیقه بین ارسال‌های آزمایشی صبر کنید.':e.status===404?'اشتراک این دستگاه در سامانه ثبت نشده؛ فعال‌سازی اعلان را دوباره بزنید.':e.status===403?'نشست مدیر پایان یافته؛ دوباره وارد مدیریت شوید.':'ارسال آزمایشی انجام نشد. کمی بعد دوباره تلاش کنید.')}};\nawait refresh();\n}catch{tell('راه‌اندازی اعلان ممکن نشد.')}\n})();"
const bytes64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const read64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))
const pushPublic=j=>bytes64(Uint8Array.from([4,...read64(j.x),...read64(j.y)]))
function pushEndpoint(v){
 if(typeof v!=='string'||v.length>2048)return null
 try{const u=new URL(v);if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.search)return null
 const h=u.hostname
 if(h==='fcm.googleapis.com'&&/^\/(fcm\/send|wp)\/[^/]+$/.test(u.pathname))return u
 if(h==='updates.push.services.mozilla.com'&&/^\/wpush\/v[12]\/[^/]+$/.test(u.pathname))return u
 if((h==='web.push.apple.com'||h.endsWith('.push.apple.com'))&&u.pathname.length>10)return u
 return null}catch{return null}
}
async function sendPush(env,endpoint){
 const u=pushEndpoint(endpoint);if(!u)return 400
 const jwk=JSON.parse(env.PUSH_VAPID_JWK)
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const enc=new TextEncoder()
 const jwt=bytes64(enc.encode(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+bytes64(enc.encode(JSON.stringify({aud:u.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:support@notify.meditoos.ir'})))
 const sig=bytes64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(jwt)))
 let status=0
 try{const r=await fetch(u.href,{method:'POST',redirect:'manual',headers:{Authorization:'vapid t='+jwt+'.'+sig+', k='+pushPublic(jwk),TTL:'3600',Urgency:'normal'},signal:AbortSignal.timeout(8000)});status=r.status;await r.body?.cancel()}catch{}
 if(status===404||status===410)await env.DB.prepare('DELETE FROM meditoos_push_subscriptions WHERE endpoint=?').bind(endpoint).run()
 else await env.DB.prepare("UPDATE meditoos_push_subscriptions SET last_status=?,last_attempt=CURRENT_TIMESTAMP WHERE endpoint=?").bind(status,endpoint).run()
 return status
}
async function broadcastPush(env){
 if(!env.PUSH_VAPID_JWK)return
 const {results}=await env.DB.prepare('SELECT endpoint FROM meditoos_push_subscriptions LIMIT 20').all()
 await Promise.allSettled(results.map(r=>sendPush(env,r.endpoint)))
}
const pushJson=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
async function pushRoute(req,env,path){
 if(path==='/contact/push-sw.js'||path==='/contact/push-client.js'){
  if(req.method!=='GET')return new Response(null,{status:405})
  return new Response(path.endsWith('sw.js')?PUSH_SW:PUSH_CLIENT,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}})
 }
 if(!await admin(req,env)){if(path==='/contact/push')return page('اعلان دستگاه','<article><h1>اعلان دستگاه</h1><p>برای فعال‌سازی اعلان ابتدا وارد حساب مدیر شوید.</p><a href="/dashboard">ورود به مدیریت</a></article>',403);return pushJson({error:'ورود مدیر لازم است.'},403)}
 if(path==='/contact/push'){
  if(req.method!=='GET')return new Response(null,{status:405})
  const r=page('اعلان دستگاه','<article><h1>اعلان پیام‌های پشتیبانی</h1><p>برای دریافت اعلان حتی هنگام بسته بودن صفحه، مجوز اعلان را روی همین دستگاه فعال کنید. متن خصوصی پیام در اعلان نمایش داده نمی‌شود.</p><p id="push-status" role="status">در حال بررسی…</p><button id="push-enable" disabled>فعال‌سازی اعلان</button><button id="push-test" disabled>ارسال اعلان آزمایشی</button><button id="push-disable" disabled>غیرفعال‌سازی اعلان</button><p><a href="/contact/todo">بازگشت به پیام‌ها</a></p></article><script src="/contact/push-client.js" defer></script>')
  const h=new Headers(r.headers);h.set('Content-Security-Policy',"default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  return new Response(r.body,{status:r.status,headers:h})
 }
 if(!env.PUSH_VAPID_JWK)return pushJson({error:'سرویس آماده نیست.'},503)
 if(req.method==='GET')return pushJson({key:pushPublic(JSON.parse(env.PUSH_VAPID_JWK))})
 if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return pushJson({error:'درخواست نامعتبر.'},403)
 if(Number(req.headers.get('Content-Length'))>4096)return pushJson({error:'حجم نامعتبر.'},413)
 const data=await req.json();const u=pushEndpoint(data.endpoint);if(!u)return pushJson({error:'اشتراک نامعتبر.'},400)
 const endpoint=u.href
 if(data.action==='subscribe'){
  const r=await env.DB.prepare('INSERT OR IGNORE INTO meditoos_push_subscriptions(endpoint) SELECT ? WHERE (SELECT COUNT(*) FROM meditoos_push_subscriptions)<20').bind(endpoint).run()
  if(!r.meta.changes&&!await env.DB.prepare('SELECT 1 FROM meditoos_push_subscriptions WHERE endpoint=?').bind(endpoint).first())return pushJson({error:'سقف دستگاه‌ها تکمیل است.'},409)
  return pushJson({ok:true})
 }
 if(data.action==='unsubscribe'){await env.DB.prepare('DELETE FROM meditoos_push_subscriptions WHERE endpoint=?').bind(endpoint).run();return pushJson({ok:true})}
 if(data.action==='test'){
  const r=await env.DB.prepare("UPDATE meditoos_push_subscriptions SET last_attempt=CURRENT_TIMESTAMP WHERE endpoint=? AND (last_attempt IS NULL OR last_attempt<datetime('now','-1 minute'))").bind(endpoint).run()
  if(!r.meta.changes){const exists=await env.DB.prepare('SELECT 1 FROM meditoos_push_subscriptions WHERE endpoint=?').bind(endpoint).first();return exists?pushJson({error:'ارسال اخیر انجام شده.'},429):pushJson({error:'اشتراک موجود نیست.'},404)}
  const status=await sendPush(env,endpoint);return pushJson({accepted:status>=200&&status<300,status})
 }
 return pushJson({error:'عملیات نامعتبر.'},400)
}

async function handle(req,env,ctx){
 const u=new URL(req.url),path=u.pathname.replace(/\/$/,''),post=req.method==='POST',summary=path==='/contact/notifications',markdown=path==='/contact/todo.md',privatePage=path==='/contact/todo'||summary||markdown
 if(['/contact/push','/contact/push-api','/contact/push-sw.js','/contact/push-client.js'].includes(path))return pushRoute(req,env,path)
 if(path==='/contact/public-todo.json'){
  if(req.method!=='GET')return new Response(null,{status:405})
  const {results}=await env.DB.prepare("SELECT id,area,message FROM saba_developer_todo WHERE public_todo=1 ORDER BY created_at,id LIMIT 1000").all()
  return Response.json(results,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
 }
 if(path!=='/contact'&&!privatePage)return fetch(req)
 const fail=(status,msg)=>page('پشتیبانی','<article>'+msg+'</article>',status)
 if(!post&&!['GET','HEAD'].includes(req.method))return fail(405,'درخواست نامعتبر است.')
 if(privatePage&&!await admin(req,env))return fail(403,'برای مشاهده پیشنهادها <a href="/dashboard">وارد پنل مدیریت شوید</a>.')
 if(markdown){
  if(post)return fail(405,'درخواست نامعتبر است.')
  const {results}=await env.DB.prepare("SELECT id,area,message,state,created_at FROM saba_developer_todo ORDER BY created_at DESC,id DESC LIMIT 1000").all()
  const lines=['# TODO — پیام‌های پشتیبانی مدیتوس','',...results.flatMap(r=>['## '+r.id+' | '+r.area+' | '+states[r.state]+' | '+r.created_at,'',...String(r.message).split(/\r?\n/).map(line=>'> '+line),''])]
  return new Response(lines.join('\n'),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="TODO.md"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }
 if(summary){
  if(post)return fail(405,'درخواست نامعتبر است.')
  const row=await env.DB.prepare("SELECT COUNT(*) AS n FROM saba_developer_todo WHERE state='new'").bind().first()
  return Response.json({unread:Number(row?.n||0)},{headers:{'Cache-Control':'private, no-store'}})
 }
 if(post){
  if(req.headers.get('Origin')!==u.origin||!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return fail(403,'فرم را از همین صفحه ارسال کنید.')
  if(!req.body||Number(req.headers.get('Content-Length'))>32000)return fail(413,'حجم پیام زیاد است.')
  const reader=req.body.getReader(),decoder=new TextDecoder()
  let raw='',size=0
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32000){await reader.cancel();return fail(413,'حجم پیام زیاد است.')}raw+=decoder.decode(value,{stream:true})}
  const data=new URLSearchParams(raw+decoder.decode()),id=data.get('key')||''
  if(!valid(id))return fail(400,'فرم را دوباره باز کنید.')
  if(privatePage){
   const state=data.get('state')
   if(!Object.hasOwn(states,state))return fail(400,'وضعیت معتبر نیست.')
   await env.DB.prepare('UPDATE saba_developer_todo SET state=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(state,id).run()
   const selected=data.get('filter')||'',start=Math.max(0,Math.min(1000000,parseInt(data.get('start'))||0));const query=new URLSearchParams();if(Object.hasOwn(states,selected))query.set('state',selected);if(start)query.set('start',String(start));return Response.redirect(u.origin+'/contact/todo'+(query.size?'?'+query.toString():''),303)
  }
  const area=data.get('area'),message=(data.get('message')||'').trim()
  if(!sections.includes(area)||message.length<5||message.length>2000)return form(false,'بخش را انتخاب کنید و بین ۵ تا ۲۰۰۰ نویسه بنویسید.',message.slice(0,2000),area)
  const normalized=message.replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))
  const sensitive=/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s-]?){10,}|رمز\s*عبور|کد\s*ملی|شماره\s*تماس|password|api[_ -]?key|token|PRIVATE KEY/i.test(normalized)
  const publish=data.get('public_todo')==='1'&&!sensitive?1:0
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(new Date().toISOString().slice(0,10)+'/'+req.headers.get('CF-Connecting-IP'))))).map(x=>x.toString(16).padStart(2,'0')).join('')
  const result=await env.DB.prepare("INSERT OR IGNORE INTO saba_developer_todo(id,area,message,source_hash,public_todo) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM saba_developer_todo WHERE created_at>=datetime('now','-10 minutes') AND source_hash=?)<8").bind(id,area,message,hash,publish,hash).run()
  if(!result.meta.changes&&!await env.DB.prepare('SELECT 1 FROM saba_developer_todo WHERE id=? AND source_hash=? AND message=? AND area=?').bind(id,hash,message,area).first())return fail(429,'تعداد درخواست‌ها زیاد است. چند دقیقه دیگر دوباره تلاش کنید.')
  if(result.meta.changes){
   ctx.waitUntil(broadcastPush(env).catch(()=>{}))
   try{
    if(!env.EMAIL||!env.SUPPORT_NOTIFY_TO)throw Object.assign(new Error('Missing notification binding'),{code:'NOT_CONFIGURED'})
    const sent=await env.EMAIL.send({from:'support@notify.meditoos.ir',to:env.SUPPORT_NOTIFY_TO,subject:'مدیتوس | پیشنهاد جدید '+id.slice(0,8).toUpperCase(),text:['پیشنهاد جدید در بخش '+area,'شماره پیگیری: '+id,'متن کامل پیام:',message,'https://meditoos.ir/contact/todo'].join('\n')})
    await env.DB.prepare("UPDATE saba_developer_todo SET email_status='sent',email_message_id=?,email_error=NULL WHERE id=?").bind(sent?.messageId||null,id).run()
   }catch(e){
    await env.DB.prepare("UPDATE saba_developer_todo SET email_status='failed',email_error=? WHERE id=?").bind(String(e.code||e.name||'unknown').slice(0,120),id).run()
   }
  }
  return page('ثبت پیشنهاد','<article><h1>پیشنهاد شما ثبت شد</h1><p>شماره پیگیری <bdi>'+id.slice(0,8).toUpperCase()+'</bdi></p><a href="/contact">ثبت پیشنهاد دیگر</a></article>')
 }
 if(!privatePage)return form(u.searchParams.get('from')==='saba')
 const filter=u.searchParams.get('state'),offset=Math.max(0,Math.min(1000000,parseInt(u.searchParams.get('start'))||0)),state=Object.hasOwn(states,filter)?filter:''
 const {results}=await env.DB.prepare("SELECT id,area,message,state,created_at FROM saba_developer_todo WHERE (?='' OR state=?) ORDER BY created_at DESC,id DESC LIMIT 26 OFFSET ?").bind(state,state,offset).all()
 const counts=(await env.DB.prepare("SELECT state, COUNT(*) AS n FROM saba_developer_todo GROUP BY state").all()).results
 const numbers=Object.fromEntries(counts.map(r=>[r.state,Number(r.n)]))
 const total=Object.values(numbers).reduce((a,b)=>a+b,0)
 const num=n=>Number(n||0).toLocaleString('fa-IR')
 const href=(v='',n=0)=>'/contact/todo'+(v||n?'?'+new URLSearchParams({...v?{state:v}:{},...n?{start:String(n)}:{}}).toString():'')
 const links=[['','همه'],...Object.entries(states)].map(([v,t])=>'<a class="filter-chip'+(state===v?' selected':'')+'" href="'+esc(href(v))+'"'+(state===v?' aria-current="page"':'')+'>'+t+' <span>'+num(v?numbers[v]:total)+'</span></a>').join('')
 const cards=results.slice(0,25).map(r=>`<article class="ticket"><div class="ticket-head"><strong>${esc(r.area)}</strong><span class="ticket-state state-${esc(r.state)}">${states[r.state]}</span></div><small class="ticket-meta"><bdi>${r.id.slice(0,8).toUpperCase()}</bdi> · ${new Date(r.created_at.replace(' ','T')+'Z').toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</small><p class="ticket-message" dir="auto">${esc(r.message)}</p><form class="ticket-form" method="post" action="/contact/todo"><input type="hidden" name="key" value="${r.id}"><input type="hidden" name="filter" value="${esc(state)}"><input type="hidden" name="start" value="${offset}"><select aria-label="وضعیت پیشنهاد" name="state">${Object.entries(states).map(([v,t])=>'<option value="'+v+'" '+(r.state===v?'selected':'')+'>'+t+'</option>').join('')}</select><button>ذخیره وضعیت</button></form></article>`).join('')
 return page('کارهای توسعه',`<section class="todo-heading"><div class="todo-top"><a class="back-link" href="/dashboard">‹ بازگشت به مدیریت</a><a class="action" href="/contact/push">تنظیم اعلان‌ها</a></div><div class="todo-hero"><div><small>پشتیبانی مدیتوس</small><h1>کارهای توسعه</h1><p>درخواست‌ها و پیشنهادها را در یک جا پیگیری کنید.</p></div><a class="action primary" href="/contact">+ ثبت پیشنهاد</a></div><div class="todo-stats"><a href="${esc(href('new'))}"><small>پیام جدید</small><strong>${num(numbers.new)}</strong></a><a href="${esc(href('review'))}"><small>در حال بررسی</small><strong>${num(numbers.review)}</strong></a><a href="${esc(href('done'))}"><small>انجام‌شده</small><strong>${num(numbers.done)}</strong></a></div><div class="todo-actions"><a class="action" href="https://github.com/mahdi2028git/medistore/blob/main/TODO.md" target="_blank" rel="noopener noreferrer">فهرست اصلی کارها ↗</a><a class="action" href="/contact/todo.md">دانلود گزارش پیام‌ها ↓</a></div></section><h2 class="inbox-title">درخواست‌ها <small>${num(state?numbers[state]:total)} مورد</small></h2><nav class="todo-filters" aria-label="فیلتر وضعیت پیام‌ها">${links}</nav>${cards||'<article class="empty-tickets">پیامی با این وضعیت وجود ندارد.</article>'}<nav class="pagination" aria-label="صفحه‌بندی">${offset>0?'<a class="action" href="'+esc(href(state,Math.max(0,offset-25)))+'">صفحه قبل</a>':''}${results.length>25?'<a class="action" href="'+esc(href(state,offset+25))+'">صفحه بعد</a>':''}</nav>`)

}
export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return page('پشتیبانی','<article>درخواست کامل نشد. کمی بعد دوباره تلاش کنید.</article>',503)}}}
