export async function readUrgentMonthState(db,shop,month,maxRows=15500){
 const table='saba_daily_urgent_targets_v1'
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first()
 if(!exists)return {rows:[],revisions:{}}
 const {results}=await db.prepare('SELECT date,revision,rows_json FROM '+table+' WHERE shop=? AND date>=? AND date<=? ORDER BY date LIMIT 32').bind(shop,month+'/01',month+'/31').all()
 if(!results||results.length>31)throw Error('Invalid urgent date scope')
 const rows=[],revisions={}
 for(const r of results){const data=JSON.parse(r.rows_json);if(!Array.isArray(data)||data.length>500||!Number.isSafeInteger(r.revision)||r.revision<1)throw Error('Invalid daily special state');revisions[r.date]=r.revision;for(const x of data){if(rows.length>=maxRows)throw Error('Too many daily special rows');rows.push({...x,date:r.date})}}
 return {rows,revisions}
}
export async function readUrgentMonth(db,shop,month){return (await readUrgentMonthState(db,shop,month)).rows}
