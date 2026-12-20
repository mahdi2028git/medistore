import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname.replace(/\/+$/,'')
 if(path==='/surveys'){
  setHeader(event,'cache-control','private, no-store')
  if(await currentImedAdmin(event)){
   event.context.surveyLinks={
    planner:'/dashboard/saba-production-planner/',
    first:'/dashboard/saba-capacity-survey?workshop=1',
    second:'/dashboard/saba-capacity-survey?workshop=2',
    month:'/dashboard/saba-capacity-survey?monthly=1'
   }
  }
  return
 }
 if(path!=='/dashboard/saba-capacity-survey')return
 setHeader(event,'cache-control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard',302)
})
