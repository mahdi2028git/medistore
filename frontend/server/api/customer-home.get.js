import {currentUser,getDB} from '../utils/db.js'
import {assignedCustomerHome} from '../../shared/customer-landing.mjs'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 const user=await currentUser(event)
 if(!user||user.role!=='customer')throw createError({statusCode:401,message:'حساب مشتری لازم است.'})
 const member=await getDB(event).prepare("SELECT m.state,p.affiliation,r.role FROM planning_team_members m LEFT JOIN planning_daily_profiles p ON p.user_id=m.user_id LEFT JOIN planning_daily_roles r ON r.user_id=m.user_id WHERE m.user_id=?").bind(user.id).first()
 return assignedCustomerHome(member)
})
