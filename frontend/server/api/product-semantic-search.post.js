import {readCatalog,publicCatalog} from '../utils/catalog-control'
import {boundedSemanticSearch} from '../utils/public-semantic-search.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 const fallback={mode:'lexical',ids:[]},env=event.context.cloudflare?.env
 if(env?.MEDITOOS_SEMANTIC_SEARCH_ENABLED!=='1'||!env?.AI||getHeader(event,'origin')!=='https://meditoos.ir'||!/^application\/json(?:;.*)?$/i.test(getHeader(event,'content-type')||''))return fallback
 const len=getHeader(event,'content-length');if(len&&(!/^\d+$/.test(len)||Number(len)>512))return fallback
 try{
  const raw=await readRawBody(event,false);if(!raw||raw.length>512)return fallback
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));if(!body||Object.keys(body).length!==1||typeof body.query!=='string')return fallback
  const rows=publicCatalog(await readCatalog(env.DB))
  return await boundedSemanticSearch({db:env.DB,ai:env.AI,enabled:env.MEDITOOS_SEMANTIC_SEARCH_ENABLED,rows,query:body.query})
 }catch{return fallback}
})
