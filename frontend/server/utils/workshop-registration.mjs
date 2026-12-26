import {assignedCustomerHome} from '../../shared/customer-landing.mjs'
import {readProductionStaffDelegation} from './planning-model.js'
// No task data is read or changed by onboarding.
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export async function readWorkshopRegistration(actor){
 if(actor.admin)return {state:'admin',path:'/production'}
 if(!actor.user||actor.user.role!=='customer')fail(403,'حساب کاربری معتبر لازم است.')
 if(actor.status==='active'){
  const delegation=await readProductionStaffDelegation(actor)
  if(delegation&&['ceo','technical'].includes(delegation.role))return {state:'active',path:'/production/staff'}
  const row=await actor.db.prepare("SELECT m.state,p.affiliation,r.role FROM planning_team_members m LEFT JOIN planning_daily_profiles p ON p.user_id=m.user_id LEFT JOIN planning_daily_roles r ON r.user_id=m.user_id WHERE m.user_id=?").bind(actor.user.id).first()
  const profile=assignedCustomerHome(row)
  return {state:profile.state,path:profile.path}
 }
 return {state:actor.status==='pending'||actor.status==='revoked'?actor.status:'unregistered',name:actor.user.name}
}
export async function requestWorkshopRegistration(actor,body,join){
 if(actor.admin||!actor.user||actor.user.role!=='customer'||actor.status==='revoked')fail(403,'دسترسی ثبت‌نام برای این حساب فعال نیست.')
 if(!body||!['workshop1','workshop2','office'].includes(body.affiliation)||Object.keys(body).some(k=>k!=='affiliation'))fail(400,'محل فعالیت را انتخاب کنید.')
 if(actor.status==='unregistered')await join(actor,{action:'join',affiliation:body.affiliation})
 // Already pending/active stays unchanged; no role or user identifier is accepted from browser.
 const row=await actor.db.prepare('SELECT state FROM planning_team_members WHERE user_id=?').bind(actor.user.id).first()
 return readWorkshopRegistration({...actor,status:row?.state||'unregistered'})
}
