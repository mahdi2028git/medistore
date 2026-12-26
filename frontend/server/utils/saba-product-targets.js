import {readPlannerGoods} from './saba-planner-goods.js'
import {plannerCatalog} from '../saba/planner-catalog.mjs'
import {sabaGoods} from './saba-goods.js'
import {registrationSeed} from './registration-seed.js'
import {storefrontMonthDemand} from './saba-storefront-demand.mjs'
import {combineManualProgramTargets,partitionManualTargets} from '../../shared/saba-product-targets.mjs'
const name='saba_manual_production_targets_v1'
export const manualTargetSchema="CREATE TABLE IF NOT EXISTS "+name+" (month TEXT NOT NULL,workshop TEXT NOT NULL,revision INTEGER NOT NULL,rows_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(month,workshop))"
export async function readManualProductionTargets(db,shop,month,knownTable=false){
 if(!knownTable){const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first();if(!t)return {revision:0,rows:[],updatedAt:null}}
 const r=await db.prepare("SELECT revision,rows_json,updated_at FROM "+name+" WHERE month=? AND workshop=?").bind(month,shop).first()
 if(!r)return {revision:0,rows:[],updatedAt:null}
 const rows=JSON.parse(r.rows_json)
 if(!Number.isSafeInteger(r.revision)||r.revision<1||!Array.isArray(rows)||rows.some(x=>typeof x.code!=='string'||typeof x.name!=='string'||!['ست','عدد'].includes(x.unit)||!Number.isSafeInteger(x.quantity)||x.quantity<0||x.quantity>1000000))throw Error('Invalid stored target')
 return {revision:r.revision,rows,updatedAt:r.updated_at}
}
export async function saveManualProductionTargets(db,shop,month,revision,rows){
 await db.prepare(manualTargetSchema).run()
 const current=await readManualProductionTargets(db,shop,month,true)
 if(current.revision!==revision)return null
 const now=new Date().toISOString(),next=revision+1
 const result=await db.prepare("INSERT INTO "+name+" (month,workshop,revision,rows_json,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(month,workshop) DO UPDATE SET revision=excluded.revision,rows_json=excluded.rows_json,updated_at=excluded.updated_at WHERE "+name+".revision=?").bind(month,shop,next,JSON.stringify(rows),now,revision).run()
 return result.meta?.changes===1?{revision:next,rows,updatedAt:now}:null
}

export async function readEligibleManualProductionTargets(db,shop,month){
 const stored=await readManualProductionTargets(db,shop,month)
 if(!stored.rows.length)return stored
 const raw=await readPlannerGoods(db)
 if(!raw?.length)throw Error('Target catalog unavailable')
 const {valid,held}=partitionManualTargets(stored.rows,plannerCatalog(raw,sabaGoods,registrationSeed),shop)
 return {...stored,rows:valid,heldCount:held.length}
}
export async function effectiveManualProductionTargets(db,shop,month,manual){
 if(!manual.rows.length)return []
 const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_commercial_demand_v1'").first()
 const confirmed=t?(await db.prepare("SELECT product_code AS code,MAX(product_name) AS name,unit,SUM(quantity) AS quantity FROM saba_commercial_demand_v1 WHERE shop=? AND due_date>=? AND due_date<=? GROUP BY product_code,unit").bind(shop,month+'/01',month+'/31').all()).results:[]
 const storefront=t?await storefrontMonthDemand(db,shop,month,confirmed).catch(()=>({known:false,combined:[]})):{known:false,combined:[]}
 return combineManualProgramTargets(manual.rows,confirmed,storefront).filter(r=>r.manual!==null)
}
