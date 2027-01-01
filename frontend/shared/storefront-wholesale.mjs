import {customerOrderUnit} from './saba-customer-production-order.mjs'

export const WHOLESALE_TIERS=Object.freeze([100,500,1000,5000])
const channels=Object.freeze({torob:'ترب',emalls:'ایمالز',digikala:'دیجی‌کالا',basalam:'باسلام',instagram:'اینستاگرام',telegram:'تلگرام',whatsapp:'واتساپ',youtube:'یوتیوب'})
export function wholesaleSource(value){
 return typeof value==='string'&&Object.hasOwn(channels,value)?value:''
}
export function wholesaleProducts(catalog){
 return Array.isArray(catalog)?catalog.filter(p=>customerOrderUnit(p)).map(p=>({...p,unit:customerOrderUnit(p)})):[]
}
export function wholesaleLink(product,quantity,source=''){
 if(!Number.isSafeInteger(product)||product<=0||!WHOLESALE_TIERS.includes(quantity))return '/production-order'
 const q=new URLSearchParams({wholesale:'1',product:String(product),quantity:String(quantity)})
 const channel=wholesaleSource(source);if(channel)q.set('source',channel)
 return '/production-order?'+q.toString()
}
// Only recognized scalar URL values may prefill an editable inquiry. Authoritative
// enrollment is checked again by the existing order endpoint when the customer submits.
export function wholesalePrefill(query,catalog){
 if(query?.wholesale!=='1')return null
 const source=wholesaleSource(query.source)
 const note='استعلام خرید عمده'+(source?' | مسیر آشنایی: '+channels[source]:'')
 const id=typeof query.product==='string'&&/^[1-9][0-9]{0,14}$/.test(query.product)?Number(query.product):null
 const quantity=typeof query.quantity==='string'&&/^[0-9]{1,4}$/.test(query.quantity)?Number(query.quantity):null
 const p=Number.isSafeInteger(id)&&WHOLESALE_TIERS.includes(quantity)?wholesaleProducts(catalog).find(row=>row.id===id):null
 return {note,line:p?{productId:p.id,name:p.name,unit:p.unit,quantity:String(quantity),color:'',size:'',print:''}:null}
}
