import {digits} from './saba-survey.mjs'
import {quantity} from './saba-order-plan.mjs'
// Accept Persian/Arabic digits and well-formed thousands groupings only.
// Empty means remove a touched manual target; zero is a valid explicit goal.
export function targetEditText(value){
 const s=digits(value??'').trim()
 return /^\d{1,3}(?:[٬,]\d{3})+$/.test(s)?s.replace(/[٬,]/g,''):s
}
export function initialTargetDraft(catalog,stored,{past=false,prior={},touched={}}={}){
 const saved=new Map(stored.map(r=>[String(r.code),r.quantity]))
 const out=Object.fromEntries(catalog.filter(g=>g.eligible).map(g=>{
  const code=String(g.code),value=Object.hasOwn(touched,code)&&Object.hasOwn(prior,code)?prior[code]:saved.has(code)?String(saved.get(code)):past||g.capacity?.suggested==null?'':String(g.capacity.suggested)
  return [code,value]
 }))
 // A refresh may remove eligibility. Keep unsaved values for review instead
 // of silently discarding them; payload validation will block the write.
 for(const code of Object.keys(touched))if(Object.hasOwn(prior,code)&&!Object.hasOwn(out,code))out[code]=prior[code]
 return out
}
export function targetDraftPayload(catalog,stored,draft,touched){
 const eligible=new Map(catalog.filter(g=>g.eligible).map(g=>[String(g.code),g]))
 const rows=new Map(),errors={}
 // The endpoint is a revision-guarded replacement. Preserve all prior
 // manual rows. If eligibility changed, refuse instead of silently deleting.
 for(const old of stored){
  const code=String(old.code),g=eligible.get(code)
  if(!g||old.unit!==g.basis){errors[code]='هدف ذخیره‌شده نیازمند تطبیق کالا و واحد است.';continue}
  rows.set(code,{code,unit:old.unit,quantity:old.quantity})
 }
 for(const code of Object.keys(touched)){
  const g=eligible.get(code)
  if(!g){errors[code]='این کالا دیگر قابل تعیین هدف نیست.';continue}
  const text=targetEditText(draft[code])
  if(!text){rows.delete(code);continue}
  const n=quantity(text)
  if(n===null){errors[code]='عدد صحیح از صفر تا یک میلیون وارد کنید.';continue}
  rows.set(code,{code,unit:g.basis,quantity:n})
 }
 return {rows:[...rows.values()].sort((a,b)=>a.code.localeCompare(b.code)),errors,touchedCount:Object.keys(touched).length}
}
