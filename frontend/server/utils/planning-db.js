import {requireCatalogAdmin} from './catalog-admin'
export async function planningDB(event,write=false){
 await requireCatalogAdmin(event,write)
 const db=event.context.cloudflare?.env?.DB
 if(!db)throw createError({statusCode:503,statusMessage:'پایگاه داده در دسترس نیست'})
 await db.prepare("CREATE TABLE IF NOT EXISTS planning_tasks (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)").run()
 return db
}
export function validTask(t){
 if(!t||typeof t!=='object'||typeof t.id!=='string'||t.id.length>80||!t.id||typeof t.title!=='string'||!t.title.trim()||t.title.length>160||!['todo','doing','review','done'].includes(t.status))return false
 return JSON.stringify(t).length<=12000
}
