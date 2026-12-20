import { getCookie, getMethod, getRequestHeader, getRequestURL, readRawBody, createError, setCookie, deleteCookie, setHeader } from 'h3'
export const IMED_PREFIX='/dashboard/imed-manager'
const ORIGINAL='https://imed-manager-site.mahdigithub28.workers.dev'
const PAGES=new Set(['/matching','/workspace','/login','/users.html','/forgot-password.html','/mihan-v10.html','/mihan-xml-review.html','/import-data','/index.html'])
const ASSETS=new Set(['/assets/mihan-graph.js','/assets/cytoscape.min.js'])
const PUBLIC_POST=new Set(['/api/login/challenge','/api/login','/api/logout','/api/password-reset/request','/api/password-reset/verify','/api/password-reset/confirm','/api/invitations/verify','/api/invitations/accept'])
export function isPublicImedRoute(suffix,method,params){
 return (['GET','HEAD'].includes(method)&&((suffix==='/login'||suffix==='/forgot-password.html')||(suffix==='/users.html'&&/^[a-f0-9]{64}$/.test(params.get('invite')||''))))||(suffix==='/api/session'&&method==='GET')||(method==='POST'&&PUBLIC_POST.has(suffix))
}
const noStore={'cache-control':'private, no-store','x-content-type-options':'nosniff'}
function binding(event){const b=event.context.cloudflare?.env?.IMED_MANAGER;if(!b)throw createError({statusCode:503,statusMessage:'سامانه مدیریت موقتاً در دسترس نیست'});return b}
function sessionCookie(event){const token=getCookie(event,'imed_session');return token&&/^[-_a-zA-Z0-9]{20,256}$/.test(token)?'imed_session='+token:''}
export async function currentImedAdmin(event){
 const cookie=sessionCookie(event);if(!cookie)return false;
 try{const r=await binding(event).fetch(new Request(ORIGINAL+'/api/session',{headers:{cookie},redirect:'manual'}));return r.ok&&(await r.json()).role==='admin'}catch{return false}
}
export function imedPath(path){return path==='/matching'||path==='/'||path==='/index.html'?IMED_PREFIX:IMED_PREFIX+path}
export function rewriteImedText(text){
 // Rewrite only known root-relative routes in the legacy app, never customer data or external links.
 return text.replace(/(cloudApi\s*\(\s*["'\x60]\/[a-zA-Z0-9_/-]+(?=[?"'\x60]))|(["'\x60])\/(matching|workspace|login|users\.html|forgot-password\.html|mihan-v10\.html|mihan-xml-review\.html|import-data|index\.html|api|assets)(?=\/|[?"'\x60#&])/g,(m,relativeApi,q,path)=>relativeApi?m:q+imedPath('/'+path))
 .replace(/\bhref=(["'])\/\1/g,(_m,q)=>'href='+q+IMED_PREFIX+q)
}
function redirectTo(path){return new Response(null,{status:302,headers:{...noStore,location:path}})}
function errorResponse(message,status){return Response.json({error:message},{status,headers:noStore})}
export async function handleImedRequest(event){
 const incoming=getRequestURL(event);const method=getMethod(event);const path=incoming.pathname;
 if(path!==IMED_PREFIX&&!path.startsWith(IMED_PREFIX+'/'))return errorResponse('مسیر نامعتبر',404);
 let suffix=path.slice(IMED_PREFIX.length)||'/matching';if(suffix==='/')suffix='/matching';
 if(!PAGES.has(suffix)&&!ASSETS.has(suffix)&&!/^\/api\/[a-zA-Z0-9_/-]+$/.test(suffix))return errorResponse('مسیر نامعتبر',404);
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE'].includes(method))return errorResponse('روش نامعتبر',405);
 // Mutating requests must originate from the same HTTPS site.
 const origin='https://'+incoming.host;
 if(!['GET','HEAD'].includes(method)&&getRequestHeader(event,'origin')!==origin)return errorResponse('مبدأ نامعتبر',403);
 const publicRequest=isPublicImedRoute(suffix,method,incoming.searchParams);
 if(!publicRequest&&!(await currentImedAdmin(event))){
  if(suffix.startsWith('/api/')||ASSETS.has(suffix))return errorResponse('ورود مدیر لازم است',403);
  return redirectTo(IMED_PREFIX+'/login');
 }
 const headers=new Headers(),cookie=sessionCookie(event);if(cookie)headers.set('cookie',cookie);
 for(const name of ['content-type','accept','origin']){const value=getRequestHeader(event,name);if(value)headers.set(name,value)}
 const target=new URL(suffix+incoming.search,origin);
 // Password recovery email links keep pointing to the existing recovery flow.
 if(suffix==='/api/password-reset/request')target.hostname=new URL(ORIGINAL).hostname;
 let body;if(!['GET','HEAD'].includes(method)){const contentLength=Number(getRequestHeader(event,'content-length')||0);if(contentLength>25*1024*1024)return errorResponse('درخواست بیش از حد بزرگ است',413);body=await readRawBody(event,false);if(body&&body.byteLength>25*1024*1024)return errorResponse('درخواست بیش از حد بزرگ است',413);}
 const upstream=await binding(event).fetch(new Request(target,{method,headers,body,redirect:'manual'}));
 const out=new Headers(upstream.headers);out.delete('content-length');out.delete('content-encoding');out.delete('etag');out.set('cache-control','private, no-store');
 // Preserve host-only Secure/HttpOnly session cookies; never pass store customer cookies upstream.
 const loc=out.get('location');if(loc){const u=new URL(loc,target);if(u.origin!==target.origin&&u.origin!==ORIGINAL)return errorResponse('مسیر بازگشت نامعتبر',502);out.set('location',imedPath(u.pathname)+u.search+u.hash);}
 if(method==='HEAD'||[204,304].includes(upstream.status))return new Response(null,{status:upstream.status,headers:out});
 const type=out.get('content-type')||'';
 if(suffix==='/api/login'&&upstream.ok){
  const j=await upstream.json();
  if(j.role!=='admin')return errorResponse('فقط حساب مدیر مجاز است',403);
  const issued=upstream.headers.get('set-cookie')||'';
  const sid=issued.match(/(?:^|[,;]\s*)imed_session=([a-f0-9]{64})(?=;|$)/)?.[1];
  if(!sid)return errorResponse('نشست ورود از سامانه آیمد دریافت نشد؛ دوباره تلاش کنید.',502);
  const verified=await binding(event).fetch(new Request(ORIGINAL+'/api/session',{headers:{cookie:'imed_session='+sid},redirect:'manual'}));
  if(!verified.ok||(await verified.json()).role!=='admin')return errorResponse('اعتبار نشست مدیر تأیید نشد؛ دوباره تلاش کنید.',502);
  // Use H3's native cookie API so Nitro persists the host-only cookie on the outer response.
  setCookie(event,'imed_session',sid,{httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:28800});
  setHeader(event,'Cache-Control','private, no-store');
  return {ok:true,role:'admin'};
 }
 if(suffix==='/api/logout'&&upstream.ok){
  deleteCookie(event,'imed_session',{httpOnly:true,secure:true,sameSite:'strict',path:'/'});
  setHeader(event,'Cache-Control','private, no-store');
  return {ok:true};
 }
 if(type.includes('text/html')){
  let html=await upstream.text();
  if(suffix==='/login'&&incoming.searchParams.get('next')==='dashboard')html=html.replaceAll("location.href='/matching'","location.href='/dashboard?mode=owner'");
  html=rewriteImedText(html);
  if(suffix==='/login')html=html.replace('ورود به IMED Manager','ورود به مدیریت آیمد');
  if(suffix==='/matching')html=html.replace('<div class="shared-header-actions">','<div class="shared-header-actions"><a href="/dashboard?mode=owner">پنل مدیریت مدیتوس</a>');
  // All private embedded documents are same-origin only.
  out.set('x-frame-options','SAMEORIGIN');
  return new Response(html,{status:upstream.status,headers:out})
 }
 if(suffix==='/assets/mihan-graph.js')return new Response(rewriteImedText(await upstream.text()),{status:upstream.status,headers:out});
 // Invitations continue to use the standalone application's registration page (viewer accounts are not store admins).
 if(suffix==='/api/admin/invitations'&&upstream.ok&&type.includes('application/json')){const j=await upstream.json();if(j.url){const u=new URL(j.url);j.url=ORIGINAL+'/users.html'+u.search}return new Response(JSON.stringify(j),{status:upstream.status,headers:out})}
 return new Response(upstream.body,{status:upstream.status,headers:out})
}
