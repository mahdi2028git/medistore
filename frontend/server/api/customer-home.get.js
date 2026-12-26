import {currentUser,getDB} from '../utils/db.js'
import {assignedCustomerHome} from '../../shared/customer-landing.mjs'
import {readProductionStaffDelegation} from '../utils/planning-model.js'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const user=await currentUser(event)
 if(!user||user.role!=='customer')throw createError({statusCode:401,message:'حساب مشتری لازم است.'})
 const member=await getDB(event).prepare("SELECT m.state,p.affiliation,r.role FROM planning_team_members m LEFT JOIN planning_daily_profiles p ON p.user_id=m.user_id LEFT JOIN planning_daily_roles r ON r.user_id=m.user_id WHERE m.user_id=?").bind(user.id).first()
 if(member?.state==='active'){
  const delegation=await readProductionStaffDelegation({admin:false,db:getDB(event),user,status:member.state})
  if(delegation&&['ceo','technical'].includes(delegation.role))return {state:'active',role:delegation.role,affiliation:null,label:delegation.role==='ceo'?'مدیرعامل':'مسئول فنی',path:'/production/staff'}
 }
 return assignedCustomerHome(member)
})
