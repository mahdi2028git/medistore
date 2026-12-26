export async function readUrgentMonth(db,shop,month){
 const table='saba_daily_urgent_targets_v1'
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first()
 if(!exists)return []
 const {results}=await db.prepare('SELECT date,rows_json FROM '+table+' WHERE shop=? AND date>=? AND date<=? ORDER BY date LIMIT 32').bind(shop,month+'/01',month+'/31').all()
 if(!results||results.length>31)throw Error('Invalid urgent date scope')
 return results.flatMap(r=>JSON.parse(r.rows_json).map(x=>({...x,date:r.date})))
}
