// Logout must revoke local encrypted production views even if another tab
// is still decrypting/saving. Nothing in this helper stores private data.
export const savedViewPrefix='saba:production:saved-view:v1:'
export const savedViewRevocationKey=savedViewPrefix+'revision'
export function clearSavedProductionViews(storage){
 try{
  const s=storage??globalThis.localStorage
  if(!s)return
  // Remove the previous revision even if the quota prevents a new write.
  s.removeItem(savedViewRevocationKey)
  try{s.setItem(savedViewRevocationKey,Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''))}catch{}
  s.removeItem(savedViewPrefix+'plan');s.removeItem(savedViewPrefix+'reports')
 }catch{}
}
