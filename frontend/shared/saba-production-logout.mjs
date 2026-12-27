// The central account session and, for the verified owner, the existing IMED
// administrator session are distinct. Revoke both as applicable; never merely
// hide private content or treat a failed logout as success.
export async function leaveProductionSession(request,scope){
 if(!scope?.allowed?.length)throw Error('scope')
 const standard=await request('/api/logout',{method:'POST',retry:0,cache:'no-store'})
 if(standard?.ok!==true)throw Error('logout')
 if(scope.admin===true){
  const owner=await request('/dashboard/imed-manager/api/logout',{method:'POST',retry:0,cache:'no-store'})
  if(owner?.ok!==true)throw Error('logout')
 }
 return true
}
