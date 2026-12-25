import {rankProducts,productSearchText,normalizeProductName} from '../shared/product-name-search.mjs'
import {searchAdditionalProducts} from '../shared/saba-additional-public-catalog.mjs'
export function headerProductSuggestions(products,query){
 if(!normalizeProductName(query))return []
 const commerce=(products??[]).map(p=>({...p,code:p.code??p.id,_type:'product',_product:p,_key:'product-'+p.id}))
 const informational=searchAdditionalProducts(query).map(p=>({...p,_type:'information',_product:p,_key:'info-'+p.slug,description:p.variants.join(' ')}))
 return rankProducts([...commerce,...informational],query,{text:r=>productSearchText(r)+' '+(r.group??'')}).slice(0,8).map(r=>({
  key:r._key,product:r._product,name:r.name,information:r._type==='information',
  subtitle:r._type==='information'?'برگه معرفی اولیه · '+r.group:[r.group,(r.specs??[]).find(s=>s.label==='مدل')?.value].filter(Boolean).join(' · '),
  href:r._type==='information'?'/production-catalog?model='+encodeURIComponent(r.slug):'/products/'+r.id
 }))
}
