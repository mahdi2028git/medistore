import {planningDB} from '../../utils/planning-db'
export default defineEventHandler(async event=>{
 const db=await planningDB(event)
 const rows=await db.prepare('SELECT payload FROM planning_tasks ORDER BY updated_at DESC LIMIT 2000').all()
 return {tasks:(rows.results||[]).map(r=>JSON.parse(r.payload))}
})
