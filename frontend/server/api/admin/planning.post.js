import {planningDB,validTask} from '../../utils/planning-db'
export default defineEventHandler(async event=>{
 const db=await planningDB(event,true)
 const body=await readBody(event)
 if(!body||!['upsert','delete'].includes(body.action)||typeof body.id!=='string'||body.id.length>80)throw createError({statusCode:400,statusMessage:'درخواست نامعتبر'})
 if(body.action==='delete'){await db.prepare('DELETE FROM planning_tasks WHERE id=?').bind(body.id).run();return {ok:true}}
 if(!validTask(body.task)||body.task.id!==body.id)throw createError({statusCode:400,statusMessage:'اطلاعات کار نامعتبر'})
 await db.prepare('INSERT INTO planning_tasks(id,payload,updated_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind(body.id,JSON.stringify(body.task),new Date().toISOString()).run()
 return {ok:true}
})
