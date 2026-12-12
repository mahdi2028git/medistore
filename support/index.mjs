const sections=['تولیدیار صبا','فروشگاه مدیتوس','پنل مدیریت','لیبل و ثبت کالا','سایر بخش‌ها']
const states={new:'جدید',review:'در حال بررسی',done:'انجام‌شده',closed:'بسته‌شده'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const back='<a href="/">فروشگاه مدیتوس</a> · <a href="/dashboard/saba-production-planner/#calc">تولیدیار صبا</a>'
function page(title,body,status=200){
 return new Response(`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | مدیتوس</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f3f7f7;color:#17364a;font:16px/1.95 Tahoma,Arial,sans-serif}main{max-width:680px;margin:auto;padding:26px 15px}header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}strong{font-size:21px;color:#086760}a{color:#086760;text-decoration:underline;text-underline-offset:4px}article{background:white;border:1px solid #dbe6e7;border-radius:20px;padding:clamp(16px,4vw,32px);margin:14px 0;box-shadow:0 6px 24px #15334a08}h1{font-size:24px;margin:0}p{margin:6px 0 16px;overflow-wrap:anywhere;white-space:pre-wrap}label{display:block;font-weight:bold;margin:16px 0 5px}textarea,select,button{font:inherit;width:100%;border:1px solid #9fb6bf;padding:10px;border-radius:11px;background:white;color:inherit}textarea{resize:vertical;min-height:145px}button{background:#076c65;color:white;font-weight:bold;border:0;cursor:pointer;margin-top:15px}button:hover{background:#07564f}small,footer{font-size:14px;color:#526979}footer{text-align:center}nav{display:flex;flex-wrap:wrap;gap:14px}bdi{font-family:monospace}aside{background:#e5f6ef;padding:12px;border-radius:12px}</style>
<main><header><strong>مدیتوس</strong><a href="/contact">تماس با پشتیبانی</a></header>${body}<footer>${back}</footer></main></html>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin'}})
}
function form(saba,error='',message='',area=''){
 return page('پیشنهاد به تیم توسعه',`<article><h1>پیشنهاد به تیم توسعه</h1><p>کدام بخش را تغییر دهیم؟ پیشنهاد شما بدون نیاز به ورود برای بررسی ثبت می‌شود.</p>${error?'<aside role="alert">'+error+'</aside>':''}
<form method="post" action="/contact"><label for="area">بخش موردنظر</label><select name="area" id="area" required><option value="">انتخاب بخش</option>${sections.map((s,i)=>'<option '+((area?area===s:saba&&i===0)?'selected':'')+'>'+s+'</option>').join('')}</select>
<label for="message">شرح تغییر پیشنهادی</label><textarea name="message" id="message" minlength="5" maxlength="2000" required placeholder="مثلاً در تنظیمات کارگاه، تعداد چرخ‌های فعال کنار نام هر دستگاه نمایش داده شود.">${esc(message)}</textarea>
<small>تا ۲۰۰۰ نویسه. پیشنهادهای عمومی در فهرست عمومی کارهای توسعه منتشر می‌شوند. رمز عبور، اطلاعات شخصی، اطلاعات بیمار یا اطلاعات محرمانه وارد نکنید.</small><input type="hidden" name="key" value="${crypto.randomUUID()}"><label><input type="checkbox" name="public_todo" value="1"> انتشار متن پیشنهاد در فهرست عمومی توسعه</label><button>ثبت پیشنهاد</button></form></article>`,error?400:200)
}
async function admin(req,env){
 const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)imed_session=([-_a-zA-Z0-9]{20,256})(?:;|$)/)?.[1]
 if(!token)return false
 const r=await env.IMED_MANAGER.fetch(new Request('https://imed-manager-site.mahdigithub28.workers.dev/api/session',{headers:{cookie:'imed_session='+token},redirect:'manual'}))
 return r.ok&&(await r.json()).role==='admin'
}
const valid=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
async function handle(req,env){
 const u=new URL(req.url),path=u.pathname.replace(/\/$/,''),post=req.method==='POST',summary=path==='/contact/notifications',markdown=path==='/contact/todo.md',privatePage=path==='/contact/todo'||summary||markdown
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
   return Response.redirect(u.origin+'/contact/todo',303)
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
 const links=Object.entries(states).map(([v,t])=>'<a href="?state='+v+'">'+t+'</a>').join('')
 return page('کارهای توسعه',`<h1>کارهای توسعه</h1><nav><a href="/contact/todo.md">دریافت فایل TODO</a><a href="/contact/todo">همه</a>${links}</nav>${results.slice(0,25).map(r=>`<article><strong>${esc(r.area)}</strong> · ${states[r.state]}<br><small><bdi>${r.id.slice(0,8).toUpperCase()}</bdi> · ${new Date(r.created_at.replace(' ','T')+'Z').toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</small><p dir="auto">${esc(r.message)}</p><form method="post" action="/contact/todo"><input type="hidden" name="key" value="${r.id}"><select aria-label="وضعیت پیشنهاد" name="state">${Object.entries(states).map(([v,t])=>'<option value="'+v+'" '+(r.state===v?'selected':'')+'>'+t+'</option>').join('')}</select><button>ذخیره وضعیت</button></form></article>`).join('')||'<article>هنوز پیشنهادی در این بخش ثبت نشده است.</article>'}${results.length>25?'<a href="?state='+state+'&start='+(offset+25)+'">صفحه بعد</a>':''} <a href="/dashboard">بازگشت به مدیریت</a>`)
}
export default {async fetch(req,env){try{return await handle(req,env)}catch{return page('پشتیبانی','<article>درخواست کامل نشد. کمی بعد دوباره تلاش کنید.</article>',503)}}}
