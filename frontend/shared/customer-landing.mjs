const account='/account',planning='/production/register'
export const workshopHomes=Object.freeze({workshop1:'/production/workshop-report?workshop=1',workshop2:'/production/workshop-report?workshop=2'})
const workshopLabels={workshop1:'مسئول کارگاه ۱',workshop2:'مسئول کارگاه ۲'}
export function assignedCustomerHome(member){
 const state=['pending','active','revoked'].includes(member?.state)?member.state:'unregistered'
 if(state==='active'){
  if(member?.role==='workshop_lead'&&Object.hasOwn(workshopHomes,member.affiliation))return {state,role:'workshop_lead',affiliation:member.affiliation,label:workshopLabels[member.affiliation],path:workshopHomes[member.affiliation]}
  if(member?.role==='planning_manager')return {state,role:'planning_manager',affiliation:null,label:'مدیر برنامه‌ریزی',path:'/production/management'}
  if(Object.hasOwn(workshopHomes,member?.affiliation))return {state,role:'member',affiliation:member.affiliation,label:'عضو تأییدشدهٔ صبا',path:'/production?workshop='+(member.affiliation==='workshop1'?'1':'2')}
  return {state,role:'member',affiliation:null,label:'عضو تأییدشدهٔ صبا',path:account}
 }
 return {state,role:'customer',affiliation:null,label:'مشتری',path:account}
}
export function safeCustomerHome(profile){
 const paths=[account,planning,'/production/management','/production/staff','/production?workshop=1','/production?workshop=2',...Object.values(workshopHomes)]
 const old={'/production/team':planning,'/production/team-archive':planning,'/dashboard/planning':planning,'/dashboard/planning-legacy':planning,'/workshop-daily-report?workshop=1':workshopHomes.workshop1,'/workshop-daily-report?workshop=2':workshopHomes.workshop2}
 const target=old[profile?.path]??profile?.path
 return profile?.state==='active'&&paths.includes(target)?target:account
}
export function postCustomerAuth(next){
 if(next==='production-register')return '/production/register'
 if(typeof next==='string'&&['cart','orders','account'].includes(next))return '/'+next
 return account
}
// Panel entry is a distinct, explicit intent. Ordinary customer sign-in never
// implies enrollment; the server decides the post-enrollment destination.
export function customerAuthNext(next,panelMode=false){
 if(panelMode)return 'production-register'
 return typeof next==='string'&&['cart','orders','account','production-register'].includes(next)?next:'account'
}

