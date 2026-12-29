import {readPlannerGoods} from './saba-planner-goods.js'
import {plannerCatalog} from '../saba/planner-catalog.mjs'
import {sabaGoods} from './saba-goods.js'
import {registrationSeed} from './registration-seed.js'
import {manualTargetGoods,allTargetGoods} from '../../shared/saba-product-targets.mjs'
import {standardSetScope} from '../../shared/saba-set-capacity-report.mjs'
const project=(g,component=false)=>({shop:String(g.shop),code:String(g.code),name:g.name,unit:g.basis,model:g.model??null,alternate:g.alternate??null,component,stage:component?'intermediate':g.basis==='ست'?'set':'finished'})
export function capacityCatalog(goods,shops){return shops.flatMap(shop=>{const finalCodes=new Set(manualTargetGoods(goods,shop).map(g=>String(g.code)));return allTargetGoods(goods,shop).map(g=>project(g,!finalCodes.has(String(g.code))))})}
export async function readCapacityCatalog(db,shops){
 const raw=await readPlannerGoods(db)
 if(!raw?.length)throw Error('catalog unavailable')
 return capacityCatalog(plannerCatalog(raw,sabaGoods,registrationSeed),shops)
}
export async function readCapacityProduct(db,query,shops){
 const code=query.code??standardSetScope.code
 if(typeof code!=='string'||!/^\d{7}$/.test(code)||query.workshop!==undefined&&(!shops.includes(query.workshop))||query.unit!==undefined&&!['عدد','ست'].includes(query.unit))return null
 const raw=await db.prepare("SELECT code,name,group_name,unit,active,saleable FROM goods_master WHERE code=? AND active=1").bind(code).first()
 if(!raw)return null
 const rows=capacityCatalog(plannerCatalog([raw],sabaGoods,registrationSeed),shops)
 return rows.find(g=>g.code===code&&(query.workshop===undefined||g.shop===query.workshop)&&(query.unit===undefined||g.unit===query.unit))??null
}
