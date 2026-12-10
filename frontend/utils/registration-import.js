// Pure validation shared by import preview and API. No automatic goods-to-GTIN match.
export const textCell=v=>v==null?'':String(v).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي/g,'ی').replace(/ك/g,'ک').trim()
const key=v=>textCell(v).toLowerCase().replace(/[\s‌_\-.:()]/g,'')
const aliases={id:['id','شناسه','شناسه درخواست','شناسه محصول','شناسه مدل','registration_id','gtin_id'],gtin:['gtin','کد gtin','شماره gtin','کد تجاری','کد جهانی کالا'],irc:['irc','کد irc','شماره irc','کد ثبت تجهیزات پزشکی'],ir_code:['ir code','کد ir','ir_code','کد ایران'],name:['نام کالا','نام محصول','نام مدل','عنوان','نام کوتاه','نام','name','name_short'],status:['وضعیت','وضعیت درخواست','وضعیت ثبت','status','وضعیت تایید']}
export function parseRegistrationSheets(sheets){
 const result=[]
 for(const sheet of sheets){
  const rows=sheet.data||[]
  let header=-1,columns={}
  for(let i=0;i<Math.min(50,rows.length);i++){
   const k=rows[i].map(key),c=Object.fromEntries(Object.entries(aliases).map(([field,values])=>[field,k.findIndex(x=>values.map(key).includes(x))]))
   if(c.gtin>=0&&c.status>=0){header=i;columns=c;break}
  }
  if(header<0)continue
  for(let i=header+1;i<rows.length;i++){
   const line=rows[i]||[],values=Object.fromEntries(Object.entries(columns).map(([field,j])=>[field,j<0?'':textCell(line[j])]))
   if(!Object.values(values).some(Boolean)||(!values.id&&!values.gtin&&!values.name))continue
   // Excel stores numeric values with only 15 significant digits. IRC must be supplied as text.
   if(columns.irc>=0&&typeof line[columns.irc]==='number')values.irc='INVALID_NUMERIC_IRC'
   result.push({...values,row:i+1,sheet:String(sheet.sheet||'').slice(0,100)})
  }
 }
 if(!result.length)throw Error('ستون‌های GTIN و وضعیت یا ردیف اطلاعات در فایل پیدا نشد.')
 if(result.length>100)throw Error('حداکثر ۱۰۰ ردیف در هر نوبت؛ فایل را به چند بخش تقسیم کنید.')
 return result
}
export function normalizeStatus(v){
 const k=key(v)
 if(['approved','تاییدنهایی','تاییدشده','تایید'].includes(k))return 'approved'
 if(['cancelled','canceled','ابطالدرخواست','ابطالشده','ابطال','ردشده','لغوشده'].includes(k))return 'cancelled'
 if(['pending','درانتظارتایید','درحالبررسی','عدم‌تایید','تاییدنشده','پیشنویس','درانتظاربررسی','عدم تایید'].map(key).includes(k))return 'pending'
 return null
}
export function validGTIN(v){
 if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v))return false
 const a=[...v].map(Number),check=a.pop()
 return (10-a.reverse().reduce((n,x,i)=>n+x*(i%2===0?3:1),0)%10)%10===check
}
export function previewRegistrations(input,current){
 if(!Array.isArray(input)||input.length<1||input.length>100)throw Error('تعداد ردیف نامعتبر')
 const byId=new Map(current.map(p=>[p.id,p])),byCode=new Map(current.filter(p=>p.gtin).map(p=>[p.gtin,p.id])),seen=new Set(),codes=new Set()
 return input.map((r,i)=>{
  const rawId=textCell(r?.id),gtin=textCell(r?.gtin),irc=textCell(r?.irc),irCode=textCell(r?.ir_code),name=textCell(r?.name),status=normalizeStatus(r?.status),errors=[]
  const id=rawId?Number(rawId):byCode.get(gtin)
  const previous=byId.get(id)
  if(!Number.isSafeInteger(id)||id<1000000||id>2147483647||rawId&&!/^\d+$/.test(rawId))errors.push('شناسه ثبت معتبر لازم است')
  if(!status)errors.push('وضعیت نامشخص')
  if(gtin&&!validGTIN(gtin))errors.push('GTIN یا رقم کنترل نامعتبر')
  if(status==='approved'&&!gtin&&!previous?.gtin)errors.push('GTIN برای وضعیت تأییدشده لازم است')
  if(irc&&(typeof r?.irc!=='string'||!/^\d{16}$/.test(irc)))errors.push('IRC باید ۱۶ رقم و در اکسل از نوع متن باشد')
  if(irCode&&!/^[a-zA-Z0-9]{1,40}$/.test(irCode))errors.push('IR Code نامعتبر')
  if(previous?.gtin&&gtin&&previous.gtin!==gtin)errors.push('تغییر GTIN قبلی نیازمند بررسی جداگانه است')
  if(gtin&&byCode.has(gtin)&&byCode.get(gtin)!==id)errors.push('GTIN متعلق به شناسه دیگری است')
  if(!previous&&!name)errors.push('نام محصول جدید لازم است')
  if(name.length>300)errors.push('نام بیش از حد طولانی')
  if(seen.has(id))errors.push('شناسه تکراری در فایل')
  if(gtin&&codes.has(gtin))errors.push('GTIN تکراری در فایل')
  seen.add(id);if(gtin)codes.add(gtin)
  return {id:Number.isSafeInteger(id)?id:null,name:name||previous?.name||'',gtin:gtin||previous?.gtin||null,irc_code:irc||previous?.irc_code||null,ir_code:irCode||previous?.ir_code||null,status,previous_status:previous?.registration_status||null,new_record:!previous,row:Number.isSafeInteger(r?.row)?r.row:i+1,sheet:textCell(r?.sheet).slice(0,100),errors}
 })
}
