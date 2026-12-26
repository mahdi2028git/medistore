// Browser-local reference only: never included in an operator report or draft.
export const maxReportReferenceBytes=8*1024*1024
export function validReportReferenceImage(file){
 return !!file&&['image/jpeg','image/png','image/webp'].includes(file.type)&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=maxReportReferenceBytes
}
export function localReportReference(make,revoke){
 let current=null
 const clear=()=>{if(current!==null){revoke(current);current=null}}
 return {select(file){clear();if(!validReportReferenceImage(file))return null;current=make(file);return current},clear}
}
