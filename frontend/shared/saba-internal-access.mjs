import {stationAccess} from './saba-cutting.mjs'
export function internalProductionScope(actor,role,affiliation){
 if(actor?.admin===true)return {admin:true,manager:true,allowed:['1','2']}
 const access=stationAccess(actor,role,affiliation)
 return {admin:false,manager:access.allowed.length===2&&role==='planning_manager',allowed:access.allowed}
}
export function scopedWorkshop(scope,requested){
 if(!scope?.allowed?.length)return null
 if(requested===undefined||requested===null)return scope.allowed[0]
 return typeof requested==='string'&&scope.allowed.includes(requested)?requested:null
}
export function scopedCalendar(snapshot,scope){
 const allowed=scope?.allowed??[]
 return {asOf:snapshot.asOf,rows:snapshot.rows.filter(r=>allowed.includes(r.workshop)),months:snapshot.months.filter(r=>allowed.includes(r.workshop))}
}
