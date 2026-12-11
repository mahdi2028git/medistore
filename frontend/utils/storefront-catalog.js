// Customer catalogue helpers. No prices or availability are inferred.
export const normalizeText=s=>String(s??'').replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[‌\s]+/g,' ').toLowerCase().trim()
export const specs=p=>Array.isArray(p?.specs)?p.specs:[]
export const filterLabels=['مدل','رنگ','اندازه','جنس']
export function filterOptions(products,label){return [...new Set(products.flatMap(p=>specs(p).filter(s=>s.label===label).map(s=>s.value)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa'))}
export function filterCatalog(products,{query='',group='همه محصولات',filters={},onlyFavorites=false,favorites=[],pricedOnly=false,sort='default'}={}){
 const q=normalizeText(query).split(' ').filter(Boolean);
 // Build lookup sets once per filtering operation, never once per product.
 // Keep filtering order and public API unchanged for the existing Nuxt views.
 const favoriteIds=onlyFavorites?new Set(favorites):null;
 const activeFilters=filterLabels.filter(k=>filters[k]);
 const result=products.filter(p=>{
  if(group!=='همه محصولات'&&p.group!==group)return false;
  if(favoriteIds&&!favoriteIds.has(p.id))return false;
  if(pricedOnly&&p.price_rial==null)return false;
  const attributes=specs(p);
  if(activeFilters.some(k=>!attributes.some(s=>s.label===k&&s.value===filters[k])))return false;
  if(!q.length)return true;
  const hay=normalizeText([p.name,p.group,...attributes.map(s=>s.value),p.description].filter(Boolean).join(' '));
  return q.every(t=>hay.includes(t));
 });
 if(sort==='name')result.sort((a,b)=>a.name.localeCompare(b.name,'fa'));
 if(sort==='price'||sort==='price-desc')result.sort((a,b)=>a.price_rial==null?(b.price_rial==null?0:1):b.price_rial==null?-1:sort==='price'?a.price_rial-b.price_rial:b.price_rial-a.price_rial);
 return result;
}
export function validCartItem(item,products){return Number.isSafeInteger(item?.id)&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=1000&&products.some(p=>p.id===item.id&&p.orderable!==false)}
export function cartSummary(items,products){
 // The catalogue is indexed only for this calculation (no stale cross-request cache).
 // Preserve first-match semantics if legacy data contains a duplicate product ID.
 const byId=new Map();
 for(const product of products)if(!byId.has(product.id))byId.set(product.id,product);
 let total=0n,unpriced=0,unavailable=0;
 for(const item of items){
  const product=byId.get(item?.id);
  const valid=Number.isSafeInteger(item?.id)&&Number.isInteger(item.quantity)&&
   item.quantity>=1&&item.quantity<=1000&&product&&product.orderable!==false;
  if(!valid){unavailable++;continue}
  if(!Number.isSafeInteger(product.price_rial)||product.price_rial<0){unpriced++;continue}
  total+=BigInt(product.price_rial)*BigInt(item.quantity);
 }
 return {total:total.toString(),unpriced,unavailable};
}
