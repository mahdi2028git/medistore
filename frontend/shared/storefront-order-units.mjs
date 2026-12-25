// Storefront quantity always persists in base products (one set or one individual item).
// Mother-pack mode is a display/entry conversion only and does not change order or stock units.
export const MAX_BASE_PER_PRODUCT=1000
export function outerPackSize(product){
 const n=product?.outer_pack_count
 return Number.isSafeInteger(n)&&n>0&&n<=100000?n:null
}
export function outerPackUnit(product){
 return product?.outer_pack_unit==='ست'||/^ست(?:\s|‌|$)/.test(String(product?.name||'').trim())?'ست':'عدد'
}
export function remainingBaseUnits(existing){
 return Number.isSafeInteger(existing)&&existing>=0?Math.max(0,MAX_BASE_PER_PRODUCT-existing):0
}
export function maxEntryQuantity(mode,pack,existing=0){
 const remain=remainingBaseUnits(existing)
 return mode==='single'?remain:mode==='pack'&&Number.isSafeInteger(pack)&&pack>0?Math.floor(remain/pack):0
}
export function clampEntryQuantity(raw,max){
 const n=Number(raw)
 return Number.isFinite(n)?Math.max(1,Math.min(Math.max(1,max),Math.trunc(n))):1
}
export function requestedBaseUnits(mode,raw,pack,existing=0){
 const n=Number(raw),max=maxEntryQuantity(mode,pack,existing)
 if(!Number.isSafeInteger(n)||n<1||n>max)return null
 return mode==='pack'?n*pack:n
}
export function estimateOrderRials(unitPrice,baseUnits){
 if(!Number.isSafeInteger(unitPrice)||unitPrice<0||!Number.isSafeInteger(baseUnits)||baseUnits<1||baseUnits>MAX_BASE_PER_PRODUCT)return null
 return BigInt(unitPrice)*BigInt(baseUnits)
}
