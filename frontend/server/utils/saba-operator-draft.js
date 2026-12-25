import {validReportTab} from '../../shared/saba-operator-draft.mjs'
import {solar} from '../../shared/saba-survey.mjs'
export const reportSessionCookie='saba_report_session'
export const reportSessionCookieName=shop=>reportSessionCookie+'_'+shop
export const reportSessionPath='/api/planning/saba-operator-report'
const enc=new TextEncoder(),hex=v=>Array.from(new Uint8Array(v),b=>b.toString(16).padStart(2,'0')).join('')
const sha=async v=>hex(await crypto.subtle.digest('SHA-256',enc.encode(v)))
const validSession=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const validDay=v=>typeof v==='string'&&solar(v)===v
const secret=(env,shop)=>['1','2'].includes(shop)&&/^[a-f0-9]{64}$/.test(env?.['SABA_REPORT_KEY_'+shop+'_HASH']??'')?env['SABA_REPORT_KEY_'+shop+'_HASH']:null
async function mac(k,v){const key=await crypto.subtle.importKey('raw',enc.encode(k),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,enc.encode(v)))}
const binding=(shop,day,tab,session)=>[shop,day,tab,validSession(session)?session:'anonymous'].join('|')
export async function issueReportSession(env,shop,day,tab,session){
 const k=secret(env,shop);if(!k||!validReportTab(tab)||!validDay(day))return null
 return shop+'.'+day.replaceAll('/','-')+'.'+await mac(k,'saba-refresh-cookie-v1|'+binding(shop,day,tab,session))
}
export async function verifyReportSession(env,shop,day,tab,session,cookie){
 const expected=await issueReportSession(env,shop,day,tab,session)
 if(!expected||typeof cookie!=='string'||cookie.length!==expected.length)return false
 let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^cookie.charCodeAt(i)
 return diff===0
}
async function draftContext(key){return {scope:await sha('saba-draft-scope-v1|'+key),key}}
export async function accountDraftContext(session,who,role,affiliation,allowed,day){
 if(!validSession(session)||!Number.isSafeInteger(who)||who<1||!validDay(day)||!allowed?.length)return null
 return draftContext(await sha(['saba-account-draft-v1',session,who,role??'',affiliation??'',allowed.join(','),day].join('|')))
}
export async function capabilityDraftContext(env,shop,day,tab,session){
 const k=secret(env,shop);if(!k||!validReportTab(tab)||!validDay(day))return null
 return draftContext(await mac(k,'saba-capability-draft-v1|'+binding(shop,day,tab,session)))
}
