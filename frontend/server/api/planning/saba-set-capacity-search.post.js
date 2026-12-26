import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {readCapacityCatalog} from '../../utils/saba-capacity-catalog.js'
import {genericProductionSearchScope} from '../../utils/workshop-semantic-search.mjs'
import {boundedPreparedSemanticSearch} from '../../utils/public-semantic-search.mjs'
const fallback={mode:'lexical',codes:[]}
export default defineEventHandler(async event=>{
 const access=await requireSabaPlanningManager(event,true),env=event.context.cloudflare?.env
 if(!env?.DB||env.MEDITOOS_SEMANTIC_SEARCH_ENABLED!=='1')return fallback
 const len=getRequestHeader(event,'content-length')
 if(len&&(!/^\d+$/.test(len)||Number(len)>512))throw createError({statusCode:413})
 const raw=await readRawBody(event,false)
 if(!raw||raw.length>512)throw createError({statusCode:413})
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return fallback}
 if(!body||Object.keys(body).sort().join('|')!=='query|workshop'||!['all','1','2'].includes(body.workshop)||typeof body.query!=='string'||body.query.length>80)return fallback
 const shops=body.workshop==='all'?access.allowed:[body.workshop]
 if(shops.some(w=>!access.allowed.includes(w)))throw createError({statusCode:403})
 const rows=await readCapacityCatalog(env.DB,shops),scope=genericProductionSearchScope(rows,body.query)
 if(!scope)return fallback
 const result=await boundedPreparedSemanticSearch({db:env.DB,ai:env.AI,enabled:env.MEDITOOS_SEMANTIC_SEARCH_ENABLED,scope,namespace:'capacity-'+body.workshop})
 return result.mode==='lexical'?fallback:{mode:result.mode,codes:result.ids.map(id=>scope.candidates.find(p=>p.id===id)?.code).filter(Boolean)}
})
