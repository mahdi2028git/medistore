import {unzipSync,strFromU8,zipSync,strToU8} from 'fflate'
import {headers,legacyHeaders} from './saba-import.mjs'

const nodes=(doc,tag)=>Array.from(doc.getElementsByTagNameNS('*',tag))
const attr=(node,name)=>node.getAttribute(name)||''
function invalid(){throw Error('فایل اکسل معتبر نیست یا با قالب نمونه مطابقت ندارد.')}
function blocked(){throw Error('فایل شامل ماکرو، فرمول یا محتوای غیرمجاز است. فقط مقادیر ساده وارد کنید.')}
function xml(bytes){
 if(!bytes)invalid()
 const text=strFromU8(bytes)
 if(/<!DOCTYPE|<!ENTITY|macroEnabled|vbaProject|TargetMode\s*=\s*["']External/i.test(text))blocked()
 const doc=new DOMParser().parseFromString(text,'application/xml')
 if(nodes(doc,'parsererror').length)invalid()
 for(const tag of ['f','formula','definedName','externalReference','oleObject','hyperlink','control','dataConnection'])
  if(nodes(doc,tag).length)blocked()
 return doc
}
function rowsOf(doc,strings,title,columns){
 const out=[],indexes=new Set()
 for(const row of nodes(doc,'row')){
  const index=Number(attr(row,'r'))
  if(!Number.isInteger(index)||index<1||index>5001||indexes.has(index))invalid()
  indexes.add(index)
  const values=Array(columns.length).fill(''),seen=new Set()
  for(const c of nodes(row,'c')){
   const ref=attr(c,'r').match(/^([A-Z]+)(\d+)$/)
   if(!ref||Number(ref[2])!==index||seen.has(ref[1]))invalid()
   seen.add(ref[1])
   const type=attr(c,'t'),v=nodes(c,'v')[0]?.textContent||''
   if(!['s','inlineStr','n','str',''].includes(type))invalid()
   const value=type==='s'&&v!==''?strings[Number(v)]:type==='inlineStr'?nodes(c,'t').map(t=>t.textContent).join(''):v
   if(typeof value!=='string'||value.length>400)invalid()
   if(!value.trim())continue
   if(/^[=+@-]/.test(value.trim()))throw Error(title+' · ردیف '+index+' · مقدار یا فرمول مجاز نیست.')
   const col=ref[1].charCodeAt(0)-65
   if(ref[1].length!==1||col>=columns.length)throw Error(title+' · ردیف '+index+' · ستون اضافی')
   values[col]=value.trim()
  }
  if(index===1){
   if(columns.some((h,i)=>values[i]!==h))throw Error('عنوان ستون‌ها تغییر کرده است · '+title)
  }else if(values.some(Boolean))out.push({index,values})
 }
 if(!indexes.has(1))invalid()
 return out
}
export async function readBook(file){
 if(!/\.xlsx$/i.test(file.name)||!file.size||file.size>2_000_000)invalid()
 let total=0,count=0
 const paths=new Set()
 const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
  const path=entry.name
  if(path.endsWith('/'))return false
  if(paths.has(path)||path.includes('..')||path!=='_rels/.rels'&&!/^([\w.\[\] -]+\/)*[\w.\[\] -]+\.(xml|rels)$/i.test(path)||
     /macro|activex|externalLinks|embeddings|connections|vba|dialogsheets/i.test(path))blocked()
  paths.add(path)
  total+=entry.originalSize
  if(++count>80||total>12_000_000||entry.originalSize>4_000_000)invalid()
  return true
 }})
 const docs=new Map(Object.entries(files).map(([name,bytes])=>[name,xml(bytes)]))
 if(!docs.has('[Content_Types].xml'))invalid()
 const workbook=docs.get('xl/workbook.xml'),rels=docs.get('xl/_rels/workbook.xml.rels')
 if(!workbook||!rels)invalid()
 const targets=new Map(nodes(rels,'Relationship').map(r=>[attr(r,'Id'),attr(r,'Target')]))
 const strings=docs.has('xl/sharedStrings.xml')?nodes(docs.get('xl/sharedStrings.xml'),'si').map(si=>nodes(si,'t').map(t=>t.textContent).join('')):[]
 const legacy=!nodes(workbook,'sheet').some(s=>attr(s,'name')==='اجزا')
 const columns=legacy?legacyHeaders:headers
 const result={اجزا:[]},seen=new Set()
 for(const sheet of nodes(workbook,'sheet')){
  const title=attr(sheet,'name')
  if(seen.has(title))invalid()
  seen.add(title)
  if(['راهنما','مثال'].includes(title))continue
  if(!Object.hasOwn(headers,title))invalid()
  const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
  const target=targets.get(id)
  if(!target||! /^(\/xl\/)?worksheets\/sheet\d+\.xml$/.test(target))invalid()
  const doc=docs.get(target.startsWith('/')?target.slice(1):'xl/'+target)
  if(!doc)invalid()
  result[title]=rowsOf(doc,strings,title,columns[title])
  if(legacy)for(const row of result[title]){
   const v=row.values
   if(title==='روز')v.splice(7,1)
   if(title==='توقف'){
    if(v[5]==='برق')v.splice(5,7,'بدون توقف','0',v[6])
    else v.splice(7,5,'')
   }
  }
 }
 if(Object.keys(headers).some(k=>!result[k]))invalid()
 return result
}


import {withDays} from './saba-day.mjs'
// Keep the template's RTL layout. Cell data is always text, never executable.
export async function exportDays(form,catalog){
 const rows={کالا:[],روز:[],شیفت:[],توقف:[],اجزا:[]}
 for(const j of withDays(form).jobs){
  if(!j.actual.length)continue
  const key=[j.shop,j.code,j.variant]
  rows.کالا.push([...key,j.name,j.unit,j.estimate])
  for(const a of j.actual){
   rows.روز.push([...key,a.date,a.good,a.waste,a.rework,a.comparable?'بله':'خیر',a.packSize,a.packed])
   for(const c of a.components||[])rows.اجزا.push([...key,a.date,c.name,c.perSet,c.good])
  }
  for(const l of j.logs){
   const shift=[...key,l.date,l.shift]
   rows.شیفت.push([...shift,l.stage,l.staff,l.minutes,l.good,l.waste,l.rework])
   rows.توقف.push([...shift,...(l.cause==='برق'?['بدون توقف',0,l.stop]:[l.cause,l.stop,l.powerLost])])
  }
 }
 if(!rows.روز.length)throw Error('روز نهایی برای خروجی وجود ندارد.')
 const res=await fetch('/saba-daily.xlsx',{cache:'no-store'})
 if(!res.ok)invalid()
 const files=unzipSync(new Uint8Array(await res.arrayBuffer()))
 Object.values(rows).forEach((data,i)=>{
  const path='xl/worksheets/sheet'+(i+2)+'.xml',doc=xml(files[path])
  const sheet=nodes(doc,'sheetData')[0],ns=sheet.namespaceURI
  const element=tag=>doc.createElementNS(ns,tag)
  nodes(doc,'dimension')[0]?.remove()
  nodes(sheet,'row').slice(1).forEach(r=>r.remove())
  data.forEach((values,n)=>{
   const row=element('row')
   row.setAttribute('r',String(n+2))
   values.forEach((v,k)=>{
    if(v==null||v==='')return
    const c=element('c'),inline=element('is'),t=element('t')
    c.setAttribute('r',String.fromCharCode(65+k)+(n+2))
    c.setAttribute('t','inlineStr')
    t.textContent=String(v)
    inline.append(t);c.append(inline);row.append(c)
   })
   sheet.append(row)
  })
  files[path]=strToU8(new XMLSerializer().serializeToString(doc))
 })
 const file=new File([zipSync(files)],'saba-final-days.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
 const {prepareImport}=await import('./saba-import.mjs')
 const result=prepareImport(await readBook(file),{jobs:[],daily:{}},catalog)
 if(result.errors.length)throw Error(result.errors[0]+' · برای حفظ جزئیات دفتر رمزدار بگیرید.')
 return file
}