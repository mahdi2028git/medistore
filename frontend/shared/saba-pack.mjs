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