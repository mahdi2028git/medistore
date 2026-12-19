import {completeSetCount} from './saba-capacity.mjs'
const count=x=>Number.isInteger(x)&&x>=0&&x<=1000000
const filled=x=>x!=null&&x!==''
export const lost=l=>l.cause==='برق'?l.stop:filled(l.powerLost)?l.powerLost:null
export const nonElectric=l=>l.cause==='برق'?null:l.stop
export function production(row){
 const {components=[],packSize,packed,good}=row
 const set=row.unit==='ست'
 const names=components.map(c=>String(c.name||'').trim().replace(/ي/g,'ی').replace(/ك/g,'ک'))
 const ceiling=components.length>=2&&names.every(Boolean)&&new Set(names).size===names.length?completeSetCount(components):null
 const limit=set&&count(packSize)&&packSize>0&&count(good)?Math.floor(good/packSize):null
 let issue=''
 if(!set&&(components.length||filled(packSize)||filled(packed)))issue='اجزا و بسته فقط برای مدل ست مجاز است.'
 else if(components.length&&ceiling===null)issue='همهٔ اجزای متفاوت، نیاز هر ست و تعداد سالم هر جزء را کامل کنید.'
 else if(ceiling!==null&&good>ceiling)issue='ست واقعی بیش از سقف اجزاست.'
 else if(filled(packSize)&&(!count(packSize)||!packSize))issue='اندازه بسته باید صحیح و مثبت باشد.'
 else if(filled(packed)&&(!count(packed)||limit===null||packed>limit))issue='تعداد بسته را با اندازه بسته و تعداد ست کامل بررسی کنید.'
 return {ceiling,limit,issue,available:!issue&&limit!==null&&count(packed)?packed*packSize:null}
}
export const combined='دوخت و دکمه‌زنی'
export function sewingIssue(shop,names){
 const stages=names.map(n=>String(n||'').trim().replace(/ي/g,'ی').replace(/ك/g,'ک'))
 if(!stages.includes(combined))return ''
 if(shop!=='2')return 'دوخت و دکمه‌زنی فقط برای لباس راحتی بیمار کارگاه ۲ است.'
 if(stages.filter(n=>n===combined||n==='دوخت'||/^دکمه/.test(n)).length!==1)
  return 'دوخت و دکمه‌زنی را در یک ردیف ثبت کنید.'
 return ''
}

export function patientWear(j){
 const code=String(j?.code??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)&15).trim()
 const name=String(j?.name??'').replace(/ي/g,'ی').replace(/ك/g,'ک').trim()
 if(String(j?.shop)!=='2'||!/^41[012]\d{4}$/.test(code))return false
 return code.startsWith('412')?/^لباس بیمار (زنانه|مردانه)/.test(name):/^(پیراهن شیردهی|لباس زنانه|لباس مردانه)/.test(name)
}
