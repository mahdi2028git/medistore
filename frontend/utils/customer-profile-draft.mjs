const DIGITS='۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
// Profile fields can be completed gradually. Blank name retains the existing account label.
export function prepareProfileDraft(fields){
 const clean={}
 for(const [key,max,label] of [['name',100,'نام و نام خانوادگی'],['province',80,'استان'],['city',80,'شهر'],['address',500,'نشانی'],['postalCode',20,'کد پستی']]){
  const value=typeof fields?.[key]==='string'?fields[key].trim():''
  if(value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))return {error:label+' را بررسی کنید.'}
  clean[key]=value
 }
 if(clean.name&&clean.name.length<2)return {error:'اگر نام را وارد می‌کنید، دست‌کم دو حرف بنویسید.'}
 clean.postalCode=clean.postalCode.replace(/[۰-۹٠-٩]/g,x=>String(DIGITS.indexOf(x)%10)).replace(/[\s-]/g,'')
 if(clean.postalCode&&!/^[0-9]{10}$/.test(clean.postalCode))return {error:'کد پستی باید ده رقم باشد؛ یا آن را خالی بگذارید.'}
 const latitude=fields?.latitude??null,longitude=fields?.longitude??null
 if(!(latitude===null&&longitude===null)&&!(typeof latitude==='number'&&typeof longitude==='number'&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180))return {error:'موقعیت نقشه را دوباره انتخاب کنید یا آن را خالی بگذارید.'}
 return {values:{...clean,latitude,longitude}}
}
export function confirmedProfileSave(result,values){
 if(!result||typeof result.name!=='string')return false
 for(const key of ['province','city','address','postalCode'])if(result[key]!==values[key])return false
 if(values.name&&result.name!==values.name)return false
 return (values.latitude===null?result.latitude===null:result.latitude===Math.round(values.latitude*1e6)/1e6)&&(values.longitude===null?result.longitude===null:result.longitude===Math.round(values.longitude*1e6)/1e6)
}
