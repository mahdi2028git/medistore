import {digits} from './saba-make-estimate.mjs'
import {routeFor} from './saba-line.mjs'
const norm=s=>digits(s).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌()]/g,'')
export function sheetParts(raw,p){
 if(!raw.trim())return []
 const cells=raw.trimEnd().split('\t').map(s=>digits(s).trim())
 if(/[\r\n]/.test(raw.trim())||cells.length<5||cells[0]!==String(p.code)||norm(cells[1])!==norm(p.name))return null
 const result=[]
 // Seven triples of inputs. Only explicit numbered cutting items are shown.
 for(let i=2;i<23;i+=3){
  if(!/^2\d{6}$/.test(cells[i])||!/^برش\s/.test(cells[i+1]))continue
  if(!/^\d+$/.test(cells[i+2])||Number(cells[i+2])<1||Number(cells[i+2])>10000)return null
  result.push({code:cells[i],name:cells[i+1],each:Number(cells[i+2])})
 }
 return result
}
const shape=name=>/آستین/.test(name)?'M31 12Q48 0 66 12L57 86H39Z':/بند|نوار/.test(name)?'M12 41H88V57H12Z':/بدنه|تنه/.test(name)?'M13 21L37 9Q50 30 63 9L87 21L76 38V89H24V38Z':'M13 13H75L87 25V87H13Z'
export function detailView(host,p,showFilm){
 host.innerHTML=`<style>
 .detailView{margin-block:12px}.technical{--ink:#8bffce;--bg:#072620;--rule:#28634c;background-color:var(--bg);color:var(--ink);background-image:linear-gradient(var(--rule) 1px,transparent 1px),linear-gradient(90deg,var(--rule) 1px,transparent 1px);background-size:32px 32px;padding:14px;border-radius:12px;margin-block:12px}
 .technical.light{--ink:#07563f;--bg:#f5fff9;--rule:#dceee4}
 .technical p,.technical h3,.technical b{color:var(--ink);background:var(--bg);padding:5px}
 .technical button{border:1px solid var(--ink);color:var(--ink);background:var(--bg)}
 .technical button[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--ink)}
 .technical svg{display:block;margin:auto;width:96px}
 .technical path{stroke-dasharray:480;animation:drawCut .85s ease-out}
 @keyframes drawCut{from{stroke-dashoffset:480}to{stroke-dashoffset:0}}
 @media(prefers-reduced-motion:reduce){.technical path{animation:none}}
 </style><details class="detailView"><summary>جزئیات ساخت محصول</summary>
 <label><input type="checkbox" class="theme"> نمای روشن</label>
 <div class="technical"><h3></h3><p>شماتیک آموزشی، نه الگوی برش</p><div class="grid tiles"></div><p class="focus"></p><div class="more"></div></div>
 <button class="toFilm">نمایش مسیر و پخش</button>
 <details><summary>بررسی یک ردیف از فرمول ساخت صبا</summary>
 <p>از برگهٔ Formula در اکسل، یک ردیف کامل از ستون کد محصول کپی کنید. فقط اقلام صریح برش همین کد و نام برای بررسی نمایش داده می‌شوند. این ردیف در محاسبات ثبت نمی‌شود.</p>
 <textarea rows="2" style="width:100%" aria-label="ردیف فرمول ساخت"></textarea><p class="preview"></p></details>
 </details>`
 const q=s=>host.querySelector(s),fa=n=>Number.isFinite(n)?n.toLocaleString('fa-IR'):'ثبت نشده'
 q('.toFilm').onclick=showFilm
 q('.theme').onchange=e=>q('.technical').classList.toggle('light',e.target.checked)
 let last
 function render(x,plan){
  last=[x,plan]
  if(!q('details').open)return
  const qty=Number.isSafeInteger(x.qty)&&x.qty>0?x.qty:null
  q('h3').textContent=p.name+' · '+p.code+' · '+fa(qty)+' '+p.basis
  const parts=sheetParts(q('textarea').value,p)
  q('.preview').textContent=!parts?'کد یا نام با مدل انتخابی مطابق نیست یا ردیف نامعتبر است.':!parts.length?'قلم برش ثبت نشده':parts.map(a=>a.code+' · '+a.name+' · هر واحد '+fa(a.each)+' · کل '+fa(qty?a.each*qty:null)+' قلم').join(' / ')+' · تعداد قلم فرمول با تعداد پاس دستگاه فرق دارد.'
  const tiles=q('.tiles'),info=q('.focus'),more=q('.more')
  tiles.replaceChildren();more.replaceChildren()
  const add=text=>{const line=document.createElement('p');line.textContent=text;more.append(line)}
  const items=plan.cuts.length?plan.cuts:[{name:p.name}]
  items.forEach((c,i)=>{
   const b=document.createElement('button')
   b.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="'+shape(plan.cuts.length?c.name:'')+'"/><path stroke="currentColor" stroke-dasharray="3 5" d="M8 50H92M50 8V92"/></svg>'
   b.append(document.createTextNode(c.name||'قطعه بدون نام'))
   b.onclick=()=>{
    Array.from(tiles.children).forEach(n=>n.setAttribute('aria-pressed',String(n===b)))
    info.textContent=!plan.cuts.length?'جزئیات برش ثبت نشده است. در بخش مواد و برش قطعه اضافه کنید.':
     [c.name,'در هر واحد '+fa(c.each),'کل قطعات سالم '+fa(c.pieces),'با ضایعات '+fa(c.required),'قطعه در هر چینش '+fa(c.layout),'لایه '+fa(c.layers),'عرض الگو (سانتی‌متر) '+fa(c.width),'طول الگو (سانتی‌متر) '+fa(c.length),'قطعه در پاس '+fa(c.yield),'پاس دستگاه '+fa(c.passes),'دقیقه '+fa(c.minutes)].join(' · ')
   }
   tiles.append(b)
   if(!i)b.click()
  })
  add('منبع برش · '+(x.cutSource||'ثبت نشده')+' · '+(x.cutOK?'بررسی‌شده':'پیش‌نویس'))
  for(const c of plan.cuts)if(c.missing?.length)add((c.name||'قطعه')+' · تکمیل کنید · '+c.missing.join('، '))
  add(x.source==='confirmed'&&x.cutOK&&x.reference.trim()?'طبق تأیید شما · '+x.reference:'نمایش آموزشی · داده‌ها تأیید نشده‌اند')
  if(p.basis==='ست'){
   for(const a of x.parts){
    const required=qty&&Number.isInteger(a.need)&&a.need>0?qty*a.need:null
    const deficit=required&&Number.isInteger(a.good)?Math.max(0,required-a.good):null
    add(a.name+' · لازم برای کل '+fa(required)+' · کسری در یک روز تأمین '+fa(deficit))
   }
   add('ست در بسته '+fa(x.size)+' · بستهٔ کامل از تعداد درخواستی '+fa(qty&&Number.isInteger(x.size)&&x.size>0?Math.floor(qty/x.size):null))
  }
  const route=routeFor(p,x.routeOK?x.steps.map(s=>s.name):[])
  add(route.stages.join(' ← ')||'مسیر این مدل هنوز ثبت نشده است.')
 }
 q('details').ontoggle=()=>{if(last)render(...last)}
 q('textarea').oninput=()=>{if(last)render(...last)}
 return render
}