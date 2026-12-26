import {targetDraftPayload} from './saba-target-draft.mjs'
const shops=['1','2']
// The server assigns one workshop per production SKU. Refuse an inconsistent
// response rather than letting a shared code overwrite another workshop's draft.
export function combineTargetScopes(results,month){
 if(!Array.isArray(results)||results.length!==shops.length)throw Error('scope')
 const byShop={},seen=new Set(),catalog=[],rows=[]
 for(const result of results){
  const shop=result?.shop
  if(result?.canManage!==true)throw Object.assign(Error('forbidden'),{statusCode:403})
  if(!shops.includes(shop)||byShop[shop]||result.month!==month||!Number.isSafeInteger(result.revision)||!Array.isArray(result.catalog)||!Array.isArray(result.rows))throw Error('scope')
  const codes=new Map()
  for(const g of result.catalog){
   if(g.shop!==shop||g.eligible!==true||seen.has(g.code))throw Error('scope')
   seen.add(g.code);codes.set(g.code,g);catalog.push(g)
  }
  for(const r of result.rows){
   const g=codes.get(r.code)
   if(!g||r.unit!==g.basis)throw Error('scope')
   rows.push({...r,shop})
  }
  byShop[shop]=result
 }
 return {month,byShop,catalog,rows,heldCount:results.reduce((n,r)=>n+(r.heldCount??0),0)}
}
export function scopedTargetSaves(state,draft,touched){
 const assigned=new Set(),batches=[]
 for(const shop of shops){
  const scope=state.byShop[shop]
  if(!scope)throw Error('scope')
  const eligible=new Set(scope.catalog.map(g=>g.code))
  const changes=Object.fromEntries(Object.entries(touched).filter(([code])=>eligible.has(code)))
  const changedCodes=Object.keys(changes)
  if(!changedCodes.length)continue
  changedCodes.forEach(code=>assigned.add(code))
  const payload=targetDraftPayload(scope.catalog,scope.rows,draft,changes)
  if(Object.keys(payload.errors).length)throw Error('invalid targets')
  batches.push({shop,revision:scope.revision,rows:payload.rows,changedCodes})
 }
 if(assigned.size!==Object.keys(touched).length)throw Error('unassigned target')
 return batches
}
