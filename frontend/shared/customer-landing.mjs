const account='/account',planning='/production/team'
export const workshopHomes=Object.freeze({workshop1:'/production/workshop-report?workshop=1',workshop2:'/production/workshop-report?workshop=2'})
const workshopLabels={workshop1:'مسئول کارگاه ۱',workshop2:'مسئول کارگاه ۲'}
export function assignedCustomerHome(member){
 const state=['pending','active','revoked'].includes(member?.state)?member.state:'unregistered'
 if(state==='active'){
  if(member?.role==='workshop_lead'&&Object.hasOwn(workshopHomes,member.affiliation))return {state,role:'workshop_lead',affiliation:member.affiliation,label:workshopLabels[member.affiliation],path:workshopHomes[member.affiliation]}
  if(member?.role==='planning_manager')return {state,role:'planning_manager',affiliation:null,label:'مدیر برنامه‌ریزی',path:planning}
  return {state,role:'member',affiliation:null,label:'عضو تأییدشدهٔ صبا',path:planning}
 }
 return {state,role:'customer',affiliation:null,label:'مشتری',path:account}
}
export function safeCustomerHome(profile){
 const paths=[account,planning,...Object.values(workshopHomes)]
 const old={'/dashboard/planning':planning,'/workshop-daily-report?workshop=1':workshopHomes.workshop1,'/workshop-daily-report?workshop=2':workshopHomes.workshop2}
 const target=old[profile?.path]??profile?.path
 return profile?.state==='active'&&paths.includes(target)?target:account
}
export function postCustomerAuth(next){
 if(typeof next==='string'&&['cart','orders','account'].includes(next))return '/'+next
 return '/account?home=1'
}
