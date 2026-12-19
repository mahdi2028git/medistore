import {openLocal,saveLocal} from './saba-local.mjs'
import {solar,digits} from './saba-survey.mjs'

const prefix='saba:monthly:draft:1:'
const limit=2_000_000
export function monthlyScope(shop, date){
 const s=digits(shop).trim(), d=solar(date)
 return ['1','2'].includes(s)&&d ? s+':'+d.slice(0,7) : null
}
function storageKey(account,scope){
 if(typeof account!=='string'||!/^[a-zA-Z0-9._-]{1,120}$/.test(account)||!/^([12]):14\d{2}\/(0[1-9]|1[0-2])$/.test(scope))throw Error('scope')
 return prefix+account+':'+scope
}
function base64(bytes){
 let text=''
 for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(text)
}
export async function openMonthlyDraft({account,scope,passphrase,storage,lock}){
 const key=storageKey(account,scope), options={type:'application/octet-stream'}
 if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>256)throw Error('password')
 let value=storage.getItem(key), data=null
 if(value!==null){
  if(value.length>Math.ceil(limit/3)*4)throw Error('size')
  data=await openLocal(new Blob([Uint8Array.from(atob(value),c=>c.charCodeAt(0))],options),passphrase)
  if(data.monthlyScope!==scope||data.monthlyAccount!==account||!Number.isInteger(data.monthlyStep)||data.monthlyStep<0||data.monthlyStep>5)throw Error('scope')
 }
 let open=true
 let tail=Promise.resolve()
 function update(task){
  const next=tail.then(async()=>{
   if(!open)throw Error('locked')
   const write=async()=>{
    if(!open)throw Error('locked')
    if(storage.getItem(key)!==value)throw Error('conflict')
    return task()
   }
   return lock?lock(key,write):write()
  })
  tail=next.catch(()=>{})
  return next
 }
 async function save(form,step){
  if(!Number.isInteger(step)||step<0||step>5||!form||form.version!==1)throw Error('form')
  if(monthlyScope(scope[0],form.start)!==scope||form.jobs?.some(j=>j.shop&&digits(j.shop)!==scope[0])||Object.values(form.daily||{}).some(d=>digits(d.shop)!==scope[0]))throw Error('scope')
  const snapshot=JSON.parse(JSON.stringify(form))
  return update(async()=>{
   const encrypted=await saveLocal({...snapshot,monthlyScope:scope,monthlyAccount:account,monthlyStep:step},passphrase)
   if(!open)throw Error('locked')
   if(encrypted.size>limit)throw Error('size')
   const next=base64(new Uint8Array(await encrypted.arrayBuffer()))
   if(!open)throw Error('locked')
   if(storage.getItem(key)!==value)throw Error('conflict')
   storage.setItem(key,next);value=next
  })
 }
 return {data,save,remove:()=>update(()=>{storage.removeItem(key);value=null}), hasSaved:()=>value!==null, close:()=>{open=false;passphrase=''}}
}
