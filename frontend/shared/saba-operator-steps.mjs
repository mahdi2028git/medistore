// Restore old two-step visible form drafts without losing products or material inputs.
// A pending UUID is handled by the receipt-recovery caller and stays on step 3.
export function restoredReportStep(draft,outputError='',materialError=''){
 if(!draft||outputError)return 1
 const step=draft.v===1?(draft.step===3?3:1):[1,2,3].includes(draft.step)?draft.step:1
 return step===3&&materialError?2:step
}
