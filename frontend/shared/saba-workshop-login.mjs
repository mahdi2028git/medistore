// Only an exact named return target, never a user-supplied URL.
export function workshopLoginReturn(query){
 if(query?.next!=='workshop-daily-report')return null
 const mode=query.mode==='calculator'?'calculator':'report'
 const shop=['1','2'].includes(query.workshop)?'&workshop='+query.workshop:''
 return '/production/workshop-report?mode='+mode+shop
}
export function workshopLoginHref(mode,shop){
 const q={next:'workshop-daily-report',mode,workshop:shop},target=workshopLoginReturn(q)
 return '/login?next=workshop-daily-report&'+target.split('?')[1]
}
