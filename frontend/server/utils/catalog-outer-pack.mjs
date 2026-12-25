// Mother packs only. Values from the user's primary workshop packaging table and
// exact whole-product Sepidar BOM snapshot; see docs/MEDITOOS_OUTER_PACKS.md.
// Not the pieces inside one set, not stock, and never an inferred quantity.
export const outerPackSeed=Object.freeze({
 2078033:150,2078046:100,2078074:100,2078084:1000,
 2078097:200,2078103:100,2078107:80,2078110:400,2078115:100,
 2078798:500,2078814:150,2078834:100,
 2078884:50,2078890:100,2078894:100,2078897:100,
 2078915:150,2078929:150,2079100:400,2079195:125
})
const setIds=new Set([2078834,2078884,2078890,2078894,2078895,2078897,2078915,2078923])
const digits='۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
export function normalizeOuterPack(value){
 if(typeof value==='number'&&Number.isSafeInteger(value))value=String(value)
 if(typeof value!=='string')throw Error('تعداد در بسته مادر باید عدد صحیح باشد.')
 const cleaned=value.trim().replace(/[۰-۹٠-٩]/g,x=>String(digits.indexOf(x)%10))
 if(!cleaned)return ''
 if(!/^[1-9][0-9]{0,5}$/.test(cleaned)||Number(cleaned)>100000)throw Error('تعداد در بسته مادر باید عدد صحیح مثبت باشد یا خالی بماند.')
 return cleaned
}
export function outerPackFor(product){
 const normalized=String(product?.name||'').replace(/‌/g,' ').trim()
 const unit=setIds.has(product?.id)||product?.unit==='ست'||/^ست(?:\s|$)/.test(normalized)?'ست':'عدد'
 const profile=product?.profile||{}
 let count=null
 if(Object.hasOwn(profile,'outer_pack')){
  try{const entered=normalizeOuterPack(profile.outer_pack);count=entered?Number(entered):null}catch{}
 }else count=outerPackSeed[product?.id]??null
 return {count,unit}
}
