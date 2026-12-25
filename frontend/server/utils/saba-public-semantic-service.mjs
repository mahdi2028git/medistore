import {safeSemanticQuery,rankSemanticIndex,quantizeSemanticVector} from '../../shared/saba-public-semantic-search.mjs'
import {publicEmbeddingIndex,publicEmbeddingIndexVersion} from './saba-public-product-embeddings.mjs'
export const fallbackResult=()=>({mode:'lexical',ids:[]})
export const embeddingModel='@cf/baai/bge-m3'
export const publicSemanticDailyLimit=250
export const reserveSemanticSql="INSERT INTO saba_public_semantic_budget_v1(day,used) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<?"
export async function runPublicSemanticSearch({query,ai,enabled,reserve,readCache,writeCache,index=publicEmbeddingIndex}={}){
 const safe=safeSemanticQuery(query)
 if(!enabled||!safe||typeof ai?.run!=='function'||typeof reserve!=='function')return fallbackResult()
 try{
  const cacheKey=publicEmbeddingIndexVersion+'|'+safe
  const cached=typeof readCache==='function'?await readCache(cacheKey):null
  if(cached?.mode==='semantic'&&Array.isArray(cached.ids)&&cached.ids.length<=5&&cached.ids.every(x=>Number.isSafeInteger(x?.id)&&Number.isFinite(x.score)&&index.some(d=>d.id===x.id)))return cached
  if(!await reserve())return fallbackResult()
  const provider=await ai.run(embeddingModel,{text:[safe]})
  const vector=quantizeSemanticVector(provider?.data?.[0])
  if(!vector)return fallbackResult()
  const ids=rankSemanticIndex(index,safe,vector)
  if(!ids.length)return fallbackResult()
  const result={mode:'semantic',ids}
  if(typeof writeCache==='function')try{await writeCache(cacheKey,result)}catch{}
  return result
 }catch{return fallbackResult()}
}
