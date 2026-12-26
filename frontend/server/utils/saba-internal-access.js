import {identity} from './planning-team.js'
import {readProductionStaffDelegation} from './planning-model.js'
import {internalProductionScope} from '../../shared/saba-internal-access.mjs'
export async function requireInternalProduction(event){
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 if(event.context.internalProductionScope){
  if(event.context.internalProductionScope.staffReadOnly===true&&!['GET','HEAD'].includes(getMethod(event)))throw createError({statusCode:403,statusMessage:'این حساب فقط دسترسی مشاهده تولید دارد'})
  return event.context.internalProductionScope
 }
 const actor=await identity(event,false,{ensureSchema:false})
 const who=actor.user?.id
 const role=who?(await actor.db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role:null
 const affiliation=who?(await actor.db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation:null
 const scope=internalProductionScope(actor,role,affiliation)
 // Explicit CEO/technical/planning grants are separate from store-admin and
 // station-write roles. CEO and office technical delegates can read the calendar
 // for the designated workshop(s) without acquiring report/finance write rights.
 const delegation=who&&['ordinary','technical','planning_manager'].includes(role)?await readProductionStaffDelegation(actor):null
 if(delegation){
  if(!scope.allowed.length){scope.allowed=delegation.allowed;scope.staffReadOnly=true}
  scope.staffRoleManager=true;scope.staffManagerRole=delegation.role
 }
 if(scope.staffReadOnly===true&&!['GET','HEAD'].includes(getMethod(event)))throw createError({statusCode:403,statusMessage:'این حساب فقط دسترسی مشاهده تولید دارد'})
 if(!scope.allowed.length)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 return event.context.internalProductionScope=scope
}

export async function requireSabaPlanningManager(event,write=false){
 const scope=await requireInternalProduction(event)
 if(scope.manager!==true)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
 if(write&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)throw createError({statusCode:403,statusMessage:'مبدأ نامعتبر است'})
 return scope
}
