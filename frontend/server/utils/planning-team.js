import { currentImedAdmin } from './imed-integration.js'
import {currentUser,getDB} from './db.js'

import {teamSchema} from './planning-model.js'
export {readPlanning,writePlanning} from './planning-model.js'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export async function identity(event,write=false,{ensureSchema=true}={}){
 setHeader(event,'Cache-Control','private, no-store')
 if(write&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ درخواست معتبر نیست.')
 const admin=await currentImedAdmin(event)
 const user=admin?null:await currentUser(event)
 if(!admin&&!user)fail(401,'ابتدا وارد حساب شوید.')
 const db=getDB(event)
 if(ensureSchema)await db.batch(teamSchema.map(sql=>db.prepare(sql)))
 const status=admin?'admin':(await db.prepare('SELECT state FROM planning_team_members WHERE user_id=?').bind(user.id).first())?.state||'unregistered'
 return {db,admin,user,status}
}

