import {currentImedAdmin} from '../utils/imed-integration'
import {publicWorkshopLinks} from '../utils/public-workshop-links.js'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname.replace(/\/+$/,'')
 if(path==='/surveys'){
  setHeader(event,'cache-control','private, no-store')
  event.context.publicWorkshopLinks=await publicWorkshopLinks(event.context.cloudflare?.env?.DB)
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
 if(!['/dashboard/saba-capacity-survey','/dashboard/saba-production-settings'].includes(path))return
 setHeader(event,'cache-control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard',302)
})
