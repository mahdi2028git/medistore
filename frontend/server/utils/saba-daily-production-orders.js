import {solar} from '../../shared/saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from '../../shared/saba-period.mjs'

const table='saba_daily_production_orders'
export function dailyOrderScope(date,workshop){
 return typeof date==='string'&&solar(date)===date&&['1','2'].includes(workshop)&&officialCalendarKnown(date.slice(0,7).replace('/','-'))
}
export function dailyOrderWorking(date,workshop,today,closed=[]){
 return dailyOrderScope(date,workshop)&&typeof today==='string'&&solar(today)===today&&date>=today&&!isSabaPlanningClosedDay(date.slice(0,7).replace('/','-'),Number(date.slice(-2)))&&!closed.includes(date)
}
export function normalizeDailyOrderLines(input,workshop,catalog){
 if(!Array.isArray(input)||!input.length||input.length>150)throw Error('حداقل یک محصول و تعداد لازم است.')
 const seen=new Set(),out=[]
 for(const raw of input){
  const code=typeof raw?.code==='string'?raw.code:'',g=catalog.find(g=>String(g.code)===code&&String(g.shop)===workshop&&['عدد','ست'].includes(g.basis))
  if(!g||seen.has(code)||!Number.isSafeInteger(raw.quantity)||raw.quantity<1||raw.quantity>1000000)throw Error('محصول، کارگاه، تعداد یا ردیف تکراری نامعتبر است.')
  seen.add(code);out.push({code,name:g.name,unit:g.basis,quantity:raw.quantity,stage:g.basis==='ست'?'set':workshop==='1'?'intermediate':'finished'})
 }
 return out
}
async function exists(db){return !!(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first())}
function parse(row){
 if(!row)return null
 let lines;try{lines=JSON.parse(row.lines_json)}catch{throw Error('Invalid stored order')}
 if(!Number.isSafeInteger(row.revision)||row.revision<1||!Array.isArray(lines)||lines.length>150||lines.some(r=>!r?.code||!r.name||!['عدد','ست'].includes(r.unit)||!Number.isSafeInteger(r.quantity)||r.quantity<1||!['set','intermediate','finished'].includes(r.stage)))throw Error('Invalid stored order')
 return {date:row.order_date,workshop:row.workshop,revision:row.revision,updatedAt:row.updated_at,lines}
}
export async function savedDailyOrder(db,date,workshop,knownTable=false){
 if(!knownTable&&!(await exists(db)))return null
 return parse(await db.prepare("SELECT order_date,workshop,revision,lines_json,updated_at FROM saba_daily_production_orders WHERE order_date=? AND workshop=?").bind(date,workshop).first())
}
export async function saveDailyOrder(db,date,workshop,expectedRevision,lines,now=new Date().toISOString()){
 await db.prepare("CREATE TABLE IF NOT EXISTS saba_daily_production_orders (order_date TEXT NOT NULL,workshop TEXT NOT NULL,revision INTEGER NOT NULL,lines_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(order_date,workshop))").run()
 const prior=await savedDailyOrder(db,date,workshop,true)
 if((prior?.revision??0)!==expectedRevision)return null
 const revision=expectedRevision+1,payload=JSON.stringify(lines)
 const result=await db.prepare("INSERT INTO saba_daily_production_orders(order_date,workshop,revision,lines_json,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(order_date,workshop) DO UPDATE SET revision=excluded.revision,lines_json=excluded.lines_json,updated_at=excluded.updated_at WHERE saba_daily_production_orders.revision=?").bind(date,workshop,revision,payload,now,expectedRevision).run()
 if(result.meta?.changes!==1)return null
 return {date,workshop,revision,updatedAt:now,lines}
}
export async function listDailyOrders(db,month,workshop){
 if(!(await exists(db)))return []
 const {results}=await db.prepare("SELECT order_date,workshop,revision,lines_json,updated_at FROM saba_daily_production_orders WHERE workshop=? AND substr(order_date,1,7)=? ORDER BY order_date LIMIT 32").bind(workshop,month).all()
 return results.flatMap(row=>{const batch=parse(row);return batch.lines.map(x=>({event_id:['planned',batch.workshop,batch.date,x.code].join(':'),order_date:batch.date,workshop:batch.workshop,product_code:x.code,product_name:x.name,requested_quantity:x.quantity,source_unit:x.unit,display_unit:x.unit,stage:x.stage,planned:true,revision:batch.revision}))})
}
