import {normalizeFormulaSnapshot} from '../../shared/saba-sepidar-report.mjs'
export async function readSabaFormulas(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_sepidar_formulas (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,revision INTEGER NOT NULL)').run()
 const saved=await db.prepare('SELECT payload,revision FROM saba_sepidar_formulas WHERE id=1').first()
 return saved?{formulas:normalizeFormulaSnapshot(JSON.parse(saved.payload)),revision:saved.revision}:{formulas:[],revision:0}
}
