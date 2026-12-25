import {readCatalog,publicCatalog} from './catalog-control'
import {readPlannerGoods} from './saba-planner-goods.js'
import {sabaGoods} from './saba-goods.js'
import {registrationSeed} from './registration-seed.js'
import {plannerCatalog,productionCodeForCatalogId} from '../saba/planner-catalog.mjs'
import {commercialDemandLines,customerOrderUnit} from '../../shared/saba-customer-production-order.mjs'
// Same exact mapping for preview and approval. No stock or customer writes.
export async function mappedCustomerDemand(db,request,due,today,urgent){
 const [rawGoods,rawCatalog]=await Promise.all([readPlannerGoods(db),readCatalog(db)])
 const production=plannerCatalog(rawGoods,sabaGoods,registrationSeed),catalog=new Map(publicCatalog(rawCatalog).filter(p=>p.orderable===true).map(p=>[p.id,p])),mapping=new Map()
 for(const l of request.lines){const p=catalog.get(l.productId),code=productionCodeForCatalogId(l.productId),g=production.find(g=>g.code===code&&g.active&&g.shop&&g.kind==='محصول تولیدی');if(p&&g)mapping.set(l.productId,{...g,publicUnit:customerOrderUnit(p),publicName:p.name})}
 return commercialDemandLines(request,mapping,due,today,urgent)
}
