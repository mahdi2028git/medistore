import {identity} from './planning-team.js'
import {internalProductionScope} from '../../shared/saba-internal-access.mjs'
export async function requireInternalProduction(event){
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 if(event.context.internalProductionScope)return event.context.internalProductionScope
 const actor=await identity(event,false,{ensureSchema:false})
 const who=actor.user?.id
 const role=who?(await actor.db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role:null
 const affiliation=who?(await actor.db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation:null
 const scope=internalProductionScope(actor,role,affiliation)
 if(!scope.allowed.length)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 return event.context.internalProductionScope=scope
}

export async function requireSabaPlanningManager(event,write=false){
 const scope=await requireInternalProduction(event)
 if(scope.manager!==true)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
 if(write&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)throw createError({statusCode:403,statusMessage:'مبدأ نامعتبر است'})
 return scope
}
