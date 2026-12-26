// Exact named return target. Existing installed workshop APK permits only
// the legacy pathname, so its original token/return remains compatible.
export function workshopLoginReturn(query){
 if(query?.next!=='workshop-daily-report')return null
 const mode=query.mode==='calculator'?'calculator':'report'
 const shop=['1','2'].includes(query.workshop)?'&workshop='+query.workshop:''
 const path=query.production==='1'?'/production/workshop-report':'/workshop-daily-report'
 return path+'?mode='+mode+shop
}
export function workshopLoginHref(mode,shop,legacy=false){
 const q={next:'workshop-daily-report',mode,workshop:shop,production:legacy?'0':'1'},target=workshopLoginReturn(q)
 return '/login?next=workshop-daily-report&'+target.split('?')[1]+(legacy?'':'&production=1')
}
