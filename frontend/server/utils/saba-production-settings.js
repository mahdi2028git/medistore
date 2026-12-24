const table='saba_production_plan_settings'
export async function savedProductionPlan(db,month,workshop,knownTable=false){
 if(!knownTable){const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();if(!t)return null}
 const row=await db.prepare("SELECT revision,plan_json,updated_at FROM saba_production_plan_settings WHERE month=? AND workshop=?").bind(month,workshop).first()
 if(!row)return null
 let plan
 try{plan=JSON.parse(row.plan_json)}catch{throw Error('Invalid stored production plan')}
 if(!Number.isSafeInteger(row.revision)||row.revision<1||!plan||!Array.isArray(plan.rows)||!Array.isArray(plan.closed))throw Error('Invalid stored production plan')
 return {revision:row.revision,updatedAt:row.updated_at,plan}
}
export async function saveProductionPlan(db,month,workshop,expectedRevision,plan,now=new Date().toISOString()){
 await db.prepare("CREATE TABLE IF NOT EXISTS saba_production_plan_settings (month TEXT NOT NULL,workshop TEXT NOT NULL,revision INTEGER NOT NULL,plan_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(month,workshop))").run()
 const current=await savedProductionPlan(db,month,workshop,true)
 if((current?.revision??0)!==expectedRevision)return null
 const revision=expectedRevision+1,payload=JSON.stringify(plan)
 if(payload.length>250000)throw Error('Plan exceeds private row size limit')
 const result=await db.prepare("INSERT INTO saba_production_plan_settings(month,workshop,revision,plan_json,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(month,workshop) DO UPDATE SET revision=excluded.revision,plan_json=excluded.plan_json,updated_at=excluded.updated_at WHERE saba_production_plan_settings.revision=?").bind(month,workshop,revision,payload,now,expectedRevision).run()
 if(result.meta?.changes!==1)return null
 return {revision,updatedAt:now,plan}
}
