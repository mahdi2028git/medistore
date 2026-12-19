import {digits} from './saba-make-estimate.mjs'
const fields=['name','each','layout','layers','waste','minutes','width','length']
const integer=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000
const positive=n=>integer(n)&&n>0
const measure=n=>Number.isFinite(n)&&n>0&&n<=1000000
const validName=v=>typeof v==='string'&&v.trim().length>0&&v.length<=80&&!/^[=+@-]|[<>\x00-\x1f]/.test(v.trim())
const fa=n=>n==null?'ثبت نشده':n.toLocaleString('fa-IR',{maximumFractionDigits:4})
export function cutResult(row,qty){
 const pieces=validName(row.name)&&positive(row.each)&&positive(qty)?row.each*qty:null
 const capacity=positive(row.layout)&&positive(row.layers)?row.layout*row.layers:null
 const required=pieces!=null&&integer(row.waste)?pieces+row.waste:null
 const passes=capacity&&required?Math.ceil(required/capacity):null
 const minutes=passes&&measure(row.minutes)?Math.ceil(passes*row.minutes):null
 const missing=[]
 if(!validName(row.name))missing.push('نام قطعه')
 if(!positive(qty))missing.push('تعداد محصول')
 if(!positive(row.each))missing.push('قطعه در محصول')
 if(!positive(row.layout))missing.push('قطعه در چینش')
 if(!positive(row.layers))missing.push('لایه')
 if(!integer(row.waste))missing.push('تعداد ضایعات')
 if(!measure(row.minutes))missing.push('دقیقه هر نوبت')
 for(const key of ['width','length'])if(row[key]!=null&&!measure(row[key]))missing.push(key==='width'?'عرض':'طول')
 if(minutes!=null&&!Number.isSafeInteger(minutes))missing.push('زمان معتبر')
 return {...row,yield:capacity,pieces,required,passes,minutes:missing.length?null:minutes,missing}
}
export function describeCut(c){
 return [c.name||'قطعه بدون نام',fa(c.pieces)+' قطعه سالم',fa(c.required)+' قطعه با ضایعات',
  'ظرفیت هر نوبت '+fa(c.yield)+' قطعه',fa(c.passes)+' نوبت',fa(c.minutes)+' دقیقه',
  c.missing.length?'تکمیل کنید · '+c.missing.join('، '):''].filter(Boolean).join(' · ')
}
export function profile(p,rows,qty,source){
 if(![1,2].includes(p.shop)||!/^\d{1,20}$/.test(String(p.code))||!['عدد','ست'].includes(p.basis)||
 !Array.isArray(rows)||!rows.length||rows.length>60||!['کارگاه','فرمول پایه'].includes(source))throw Error()
 const names=new Set()
 const cuts=rows.map(c=>{
  if(!c||Object.keys(c).some(k=>!fields.includes(k))||!validName(c.name))throw Error()
  const name=digits(c.name).trim().replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase()
  if(names.has(name))throw Error()
  names.add(name)
  for(const k of fields.slice(1)){
   if(c[k]==null)continue
   if(!(k==='waste'?integer(c[k]):['minutes','width','length'].includes(k)?measure(c[k]):positive(c[k])))throw Error()
  }
  if(c.waste!=null&&!positive(qty))throw Error()
  return Object.fromEntries(fields.map(k=>[k,c[k]??null]))
 })
 return {version:1,type:'saba-cut',shop:p.shop,code:String(p.code),basis:p.basis,source,qty:positive(qty)?qty:null,cuts}
}
// Same local encrypted envelope as the daily notebook, with a distinct payload.
const bytes=new TextEncoder()
async function fileKey(password,salt){
 if(password.length<12||password.length>256)throw Error()
 const root=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},root,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function saveLocal(data,password){
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},await fileKey(password,salt),bytes.encode(JSON.stringify(data)))
 return new Blob([salt,iv,body],{type:'application/octet-stream'})
}
export async function openCut(file,password,p){
 if(file.size>2000000)throw Error()
 const bytes=new Uint8Array(await file.arrayBuffer())
 const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},await fileKey(password,bytes.slice(0,16)),bytes.slice(28))
 const data=JSON.parse(new TextDecoder().decode(body))

 if(data.version!==1||data.type!=='saba-cut'||data.shop!==p.shop||data.code!==String(p.code)||data.basis!==p.basis)throw Error()
 return profile(p,data.cuts,data.qty,data.source)
}
export function cutBook(root,p,read,replace){
 const find=id=>root.querySelector('#'+id),password=find('cutPassword'),notice=find('cutNotice')
 let pending=null
 const status=msg=>notice.textContent=msg
 const qty=()=>read().qty
 function cancel(){
  pending=null;find('cutApply').hidden=true;find('cutPending').textContent=''
 }
 function candidate(data){
  return data.cuts.map(c=>({...c,waste:data.qty===qty()?c.waste:null}))
 }
 function review(){
  if(!pending)return
  const lines=candidate(pending).map(c=>describeCut(cutResult(c,qty())))
  find('cutPending').textContent=['پیش‌نمایش فایل · '+pending.source+' · کارگاه '+p.shop+' · '+p.code,...lines,
   pending.qty!==qty()?'تیراژ متفاوت است. ضایعات را برای تعداد جدید وارد کنید.':''].join('\n')
 }
 find('cutFiles').oninput=e=>e.stopPropagation()
 find('cutSave').onclick=async()=>{
  const key=password.value;password.value=''
  try{
   const {rows,qty,source}=read()
   const data=profile(p,rows,qty,source)
   const file=await saveLocal(data,key)
   if(!root.isConnected)return
   const link=document.createElement('a')
   link.href=URL.createObjectURL(file)
   link.download='saba-cut-'+p.shop+'-'+p.code+'-'+Date.now()+'.saba'
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   status('دانلود نسخهٔ رمزدار درخواست شد. رمز را جدا نگه دارید.')
  }catch{status('رمز ۱۲ تا ۲۵۶ نویسه، منبع، نام یکتای قطعه و مقادیر عددی را بررسی کنید. برای ضایعات، تیراژ لازم است.')}
 }
 find('cutLoad').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  const key=password.value;password.value='';cancel()
  try{
   pending=await openCut(file,key,p)
   if(!root.isConnected)return
   review();find('cutApply').hidden=false
   status('اطلاعات فایل هنوز اعمال نشده است.')
  }catch{status('رمز، فایل یا تطبیق کد، واحد و کارگاه معتبر نیست. اطلاعات قبلی محفوظ است.')}
 }
 find('cutApply').onclick=()=>{
  if(!pending||!confirm('فقط ردیف‌های برش همین مدل در این صفحه با پیش‌نمایش جایگزین شوند؟ فایل قبلی تغییر نمی‌کند.'))return
  replace(candidate(pending),pending.source)
  cancel();status('در این صفحه باز شد. پیش از استفاده، مقادیر را بررسی و تأیید کنید.')
 }
 return review
}