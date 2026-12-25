import {fallbackResult,runPublicSemanticSearch,reserveSemanticSql,publicSemanticDailyLimit} from '../utils/saba-public-semantic-service.mjs'
// Optional public product-only search; disabled by default. No customer fields,
// raw query logs, private catalog scans or external credential flows.
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 if(getMethod(event)!=='POST'||getRequestHeader(event,'origin')!==getRequestURL(event).origin)return fallbackResult()
 const env=event.context.cloudflare?.env
 if(env?.SABA_PUBLIC_SEMANTIC_ENABLED!=='1'||!env?.AI||!env?.DB)return fallbackResult()
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))return fallbackResult()
 const length=getRequestHeader(event,'content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>512))return fallbackResult()
 let body;try{const raw=await readRawBody(event,false);if(!raw||raw.length>512||length&&Number(length)!==raw.length)return fallbackResult();body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return fallbackResult()}
 if(!body||Object.keys(body).length!==1||typeof body.query!=='string')return fallbackResult()
 async function cacheRequest(key){const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)));return new Request(getRequestURL(event).origin+'/_internal-public-semantic/'+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join(''))}
 const hasCache=typeof caches!=='undefined'&&caches.default
 return runPublicSemanticSearch({query:body.query,ai:env.AI,enabled:true,
  reserve:async()=>{const day=new Date().toISOString().slice(0,10),r=await env.DB.prepare(reserveSemanticSql).bind(day,publicSemanticDailyLimit).run();return r?.meta?.changes===1},
  readCache:hasCache?async key=>{try{const hit=await caches.default.match(await cacheRequest(key));return hit?await hit.json():null}catch{return null}}:null,
  writeCache:hasCache?async(key,result)=>{await caches.default.put(await cacheRequest(key),new Response(JSON.stringify(result),{headers:{'content-type':'application/json','cache-control':'public, max-age=86400'}}))}:null})
})
