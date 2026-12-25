// Small parser-time recovery UI independent of the downloadable application chunks.
// No form values, storage, network telemetry or automatic reloads.
export function installRecovery(){
 if(window.__meditoosRecovery)return
 let mounted=false,failed=false,notice=null,timer
 function remove(){if(notice){notice.remove();notice=null}}
 function render(kind){
  if(kind==='slow'&&(mounted||failed))return
  if(!document.body){document.addEventListener('DOMContentLoaded',()=>render(kind),{once:true});return}
  if(!notice){
   notice=document.createElement('aside')
   notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');notice.setAttribute('dir','rtl')
   notice.id='meditoos-connection-recovery'
   notice.style.cssText='position:fixed;inset:auto 12px 12px 12px;max-width:480px;margin:auto;z-index:2147483640;padding:14px;background:#fff;color:#254238;border:2px solid #19806f;border-radius:12px;box-shadow:0 4px 16px #0002;font:16px/1.6 Tahoma,Arial,sans-serif'
   document.body.appendChild(notice)
  }
  notice.replaceChildren()
  const message=document.createElement('p');message.style.margin='0 0 8px'
  message.textContent=kind==='slow'?'بارگذاری صفحه هنوز کامل نشده است. می‌توانید صبر کنید یا دوباره تلاش کنید.':'بارگذاری بخشی از صفحه متوقف شد. می‌توانید دوباره تلاش کنید.'
  const caution=document.createElement('small');caution.textContent='صفحه خودکار تازه نمی‌شود. قبل از باز کردن دوباره، اطلاعات ثبت‌نشده را حفظ کنید؛ ممکن است پیش‌نویس از دست برود.'
  const controls=document.createElement('div')
  function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='font:inherit;padding:8px 12px;margin:8px 0 0 6px;min-height:44px;background:white;color:#17594c;border:1px solid #19806f;border-radius:8px';b.addEventListener('click',action);return b}
  controls.append(button('باز کردن دوباره صفحه',()=>{
   // Only the explicit click reloads. Preserve query and fragment; canonical
   // homepage bypasses old edge/browser cache with the known fresh URL.
   if(location.pathname==='/'){const url=new URL(location.href);url.searchParams.set('fresh','1');location.assign(url.href)}
   else location.reload()
  }),button('بستن و ادامه',remove))
  notice.append(message,caution,controls)
 }
 function failure(){failed=true;clearTimeout(timer);render('failed')}
 function healthy(){mounted=true;clearTimeout(timer);if(!failed)remove()}
 function recovered(){mounted=true;failed=false;clearTimeout(timer);remove()}
 function assetError(event){
  const t=event.target,tag=t?.tagName
  if(tag!=='SCRIPT'&&!(tag==='LINK'&&t.rel==='stylesheet'))return
  try{const u=new URL(t.src||t.href,location.href);if(u.origin===location.origin&&u.pathname.startsWith('/_nuxt/')&&/\.(?:m?js|css)$/.test(u.pathname))failure()}catch{}
 }
 function chunkError(event){
  const message=String(event.reason?.message??'')
  if(/(?:failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading (?:css )?chunk .* failed|chunkloaderror)/i.test(message))failure()
 }
 window.addEventListener('error',assetError,true)
 window.addEventListener('unhandledrejection',chunkError)
 window.__meditoosRecovery={mounted:healthy,chunk:failure,recovered}
 timer=setTimeout(()=>render('slow'),15000)
}
export const recoveryScript='('+installRecovery.toString()+')();'
