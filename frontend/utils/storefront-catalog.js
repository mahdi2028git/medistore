// Customer catalogue helpers. No prices or availability are inferred.
export const normalizeText=s=>String(s??'').replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[‌\s]+/g,' ').toLowerCase().trim()
export const specs=p=>Array.isArray(p?.specs)?p.specs:[]
export const filterLabels=['مدل','رنگ','اندازه','جنس']
export function filterOptions(products,label){return [...new Set(products.flatMap(p=>specs(p).filter(s=>s.label===label).map(s=>s.value)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa'))}
export function filterCatalog(products,{query='',group='همه محصولات',filters={},onlyFavorites=false,favorites=[],pricedOnly=false,sort='default'}={}){
 const q=normalizeText(query).split(' ').filter(Boolean);
 const result=products.filter(p=>{
  const hay=normalizeText([p.name,p.group,...specs(p).map(s=>s.value),p.description].filter(Boolean).join(' '));
  return (group==='همه محصولات'||p.group===group)&&(!onlyFavorites||favorites.includes(p.id))&&(!pricedOnly||p.price_rial!=null)&&q.every(t=>hay.includes(t))&&filterLabels.every(k=>!filters[k]||specs(p).some(s=>s.label===k&&s.value===filters[k]));
 });
 if(sort==='name')result.sort((a,b)=>a.name.localeCompare(b.name,'fa'));
 if(sort==='price'||sort==='price-desc')result.sort((a,b)=>a.price_rial==null?(b.price_rial==null?0:1):b.price_rial==null?-1:sort==='price'?a.price_rial-b.price_rial:b.price_rial-a.price_rial);
 return result;
}
export function validCartItem(item,products){return Number.isSafeInteger(item?.id)&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=1000&&products.some(p=>p.id===item.id&&p.orderable!==false)}
export function cartSummary(items,products){let total=0n,unpriced=0,unavailable=0;for(const i of items){const p=products.find(p=>p.id===i.id);if(!validCartItem(i,products)){unavailable++;continue}if(!Number.isSafeInteger(p.price_rial)||p.price_rial<0){unpriced++;continue}total+=BigInt(p.price_rial)*BigInt(i.quantity)}return {total:total.toString(),unpriced,unavailable}}
