import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname.replace(/\/+$/,'')
 if(path!=='/dashboard/saba-capacity-survey'&&path!=='/surveys')return
 setHeader(event,'cache-control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard',302)
})
