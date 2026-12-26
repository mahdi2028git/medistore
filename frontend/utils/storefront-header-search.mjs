import {rankProducts,productSearchText,normalizeProductName} from '../shared/product-name-search.mjs'
import {publicAdditionalProductionProducts as additionalProductionProducts} from '../shared/saba-finished-public-catalog.mjs'
import {filterCatalog} from './storefront-catalog.js'

const text=r=>productSearchText(r)+' '+(r.group??'')
const activeFilter=value=>Array.isArray(value)?value.length>0:Boolean(value)
const asEntry=r=>({
 key:r._key,product:r._product,name:r.name,information:r._type==='information',
 subtitle:r._type==='information'?'برگه معرفی اولیه · '+r.group:[r.group,(r.specs??[]).find(s=>s.label==='مدل')?.value].filter(Boolean).join(' · '),
 href:r._type==='information'?'/production-catalog?model='+encodeURIComponent(r.slug):'/products/'+r.id
})
/**
 * One customer catalogue index for both full results and the dropdown.
 * Information sheets are searched one actual variant at a time; tokens from
 * different sizes/colors/weights can never create a false combined product.
 * No draft data or order/stock records are added to the customer catalogue.
 */
export function storefrontSearchResults(products,query='',options={}){
 const q=String(query??'').trim(),{group='همه محصولات',filters={},onlyFavorites=false,favorites=[],pricedOnly=false,sort='default',includeInformation=true}=options
 if(q&&!normalizeProductName(q))return []
 const candidates=filterCatalog(products??[],{query:'',group,filters,onlyFavorites,favorites,pricedOnly,sort:'default'})
 const commerce=candidates.map(p=>({...p,code:p.code??p.id,sku:p.sku??p.id,product_code:p.product_code??p.id,_type:'product',_product:p,_key:'product-'+p.id}))
 const informational=q&&includeInformation&&!onlyFavorites&&!pricedOnly&&!Object.values(filters).some(activeFilter)
  ?additionalProductionProducts.filter(p=>group==='همه محصولات'||p.group===group).flatMap(p=>p.variants.map(variant=>({
    name:p.name,slug:p.slug,group:p.group,variant,_type:'information',_product:p,_key:'info-'+p.slug
   })))
  :[]
 const seen=new Set(),entries=[]
 for(const r of rankProducts([...commerce,...informational],q,{text})){
  if(seen.has(r._key))continue
  seen.add(r._key);entries.push(asEntry(r))
 }
 if(sort==='name')entries.sort((a,b)=>a.name.localeCompare(b.name,'fa'))
 if(sort==='price'||sort==='price-desc')entries.sort((a,b)=>{
  const x=a.product.price_rial,y=b.product.price_rial
  return x==null?(y==null?0:1):y==null?-1:sort==='price'?x-y:y-x
 })
 return entries
}
export function headerProductSuggestions(products,query,options={}){
 if(!normalizeProductName(query))return []
 return storefrontSearchResults(products,query,options).slice(0,8)
}
// Optional provider can rerank only already-matched commerce entries. Keep
// informational positions and all lexical entries intact; never inject IDs.
export function rerankStorefrontMatches(entries,ids=[]){
 if(!Array.isArray(ids)||!ids.length)return entries
 const commerce=entries.filter(e=>!e.information),lookup=new Map(commerce.map(e=>[e.product.id,e])),seen=new Set(),ordered=[]
 for(const id of ids){const item=lookup.get(id);if(item&&!seen.has(id)){seen.add(id);ordered.push(item)}}
 ordered.push(...commerce.filter(e=>!seen.has(e.product.id)))
 let i=0
 return entries.map(e=>e.information?e:ordered[i++])
}
