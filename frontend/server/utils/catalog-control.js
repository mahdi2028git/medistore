import {sabaGoods} from './saba-goods.js'
import {registeredCatalog} from './registered-catalog.js'
import {registrationSeed} from './registration-seed.js'
export function mergeCatalog(updates,visibility,prices){
 const seedIds=new Set(registrationSeed.map(p=>p.id))
 const base=new Map(registeredCatalog.map(p=>[p.id,p]))
 const all=new Map([...registrationSeed.map(p=>({...base.get(p.id),...p,kind:'gtin',group:base.get(p.id)?.group||'محصولات ثبت‌شده',orderable:p.registration_status==='approved',is_new:false})),...sabaGoods].map(p=>[p.id,p]))
 for(const row of updates){
  const old=all.get(row.id)
  if(old&&old.kind!=='gtin')throw Error('Catalog ID collision')
  all.set(row.id,{...old,id:row.id,kind:'gtin',name:row.name,group:old?.group||'محصولات ثبت‌شده',gtin:row.gtin,irc_code:row.irc_code,ir_code:row.ir_code,registration_status:row.status,orderable:true,is_new:!seedIds.has(row.id)})
 }
 const settings=new Map(visibility.map(x=>[x.product_id,x])),priceMap=new Map(prices.map(x=>[x.id,x.price_rial]))
 return [...all.values()].map(p=>{
  const v=settings.get(p.id),approved=p.kind==='goods'||p.registration_status==='approved',visible=approved&&(v?!!v.visible:!p.is_new),featured=visible&&p.kind==='gtin'&&(v?!!v.featured:!p.is_new)
  return {...p,visible,featured,orderable:approved&&p.orderable!==false,price_rial:p.orderable!==false?priceMap.get(p.id)??null:null}
 })
}
export async function readCatalog(db){
 const r=await db.batch([db.prepare('SELECT id,name,gtin,irc_code,ir_code,status FROM catalog_registration_updates'),db.prepare('SELECT product_id,visible,featured FROM catalog_visibility'),db.prepare('SELECT id,price_rial FROM products')])
 return mergeCatalog(r[0].results,r[1].results,r[2].results)
}
export function publicCatalog(rows){
 return rows.filter(p=>p.visible).map(({is_new,ir_code,irc_code,registration_status,...p})=>p)
}
