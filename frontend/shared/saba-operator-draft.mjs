// Browser drafts contain private production data. Store ciphertext only, scoped to
// a verified authentication context, date and workshop. Never use localStorage.
import {clearSavedProductionViews} from './saba-saved-view-logout.mjs'
export const draftPrefix='saba-native-report-draft-v1:'
export const reportTabKey='saba-native-report-tab-v1'
const hex=v=>Array.from(new Uint8Array(v),b=>b.toString(16).padStart(2,'0')).join('')
const bytes=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16))
const contextOK=c=>c&&/^[a-f0-9]{64}$/.test(c.scope)&&/^[a-f0-9]{64}$/.test(c.key)
const text=new TextEncoder()
export const validReportTab=v=>typeof v==='string'&&/^[a-f0-9]{8}-[0-9a-f]{4}-4[a-f0-9]{3}-[89ab][0-9a-f]{3}-[a-f0-9]{12}$/.test(v)
export function operatorDraftKey(context,shop){return contextOK(context)&&['1','2'].includes(shop)?draftPrefix+context.scope+':'+shop:null}
export function lastDraftKey(context){return contextOK(context)?draftPrefix+context.scope+':last':null}
export function clearOperatorDrafts(storage){
 // The real (non-injected) calls are the shared logout/session-ending path.
 if(storage===undefined)clearSavedProductionViews()
 try{const s=storage??globalThis.sessionStorage;if(!s)return;for(let i=s.length-1;i>=0;i--){const k=s.key(i);if(k?.startsWith(draftPrefix)||k===reportTabKey)s.removeItem(k)}}catch{}
}
export async function sealOperatorDraft(context,shop,draft){
 const k=operatorDraftKey(context,shop);if(!k)return null
 const raw=JSON.stringify(draft);if(raw.length>160000)return null
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await crypto.subtle.importKey('raw',bytes(context.key),'AES-GCM',false,['encrypt'])
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text.encode(k)},key,text.encode(raw))
 return JSON.stringify({v:1,iv:hex(iv),data:hex(data)})
}
export async function openOperatorDraft(context,shop,sealed){
 const k=operatorDraftKey(context,shop);if(!k||typeof sealed!=='string'||sealed.length>1600000)return null
 try{const x=JSON.parse(sealed);if(x.v!==1||!/^[a-f0-9]{24}$/.test(x.iv)||typeof x.data!=='string'||!/^([a-f0-9]{2})+$/.test(x.data))return null
 const key=await crypto.subtle.importKey('raw',bytes(context.key),'AES-GCM',false,['decrypt'])
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(x.iv),additionalData:text.encode(k)},key,bytes(x.data));return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
 }catch{return null}
}
export function readReportTabs(storage){try{const x=JSON.parse(storage.getItem(reportTabKey)||'{}');return {active:['1','2'].includes(x.active)?x.active:null,'1':validReportTab(x['1'])?x['1']:null,'2':validReportTab(x['2'])?x['2']:null}}catch{return {active:null,'1':null,'2':null}}}
export function saveReportTab(storage,shop,nonce){if(!['1','2'].includes(shop)||!validReportTab(nonce))return;try{storage.setItem(reportTabKey,JSON.stringify({...readReportTabs(storage),active:shop,[shop]:nonce}))}catch{}}
