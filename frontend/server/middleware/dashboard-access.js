import {currentImedAdmin,IMED_PREFIX} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const url=getRequestURL(event),path=url.pathname.replace(/\/$/,'')
 if(path===''&&url.searchParams.has('reset'))return sendRedirect(event,IMED_PREFIX+'/login'+url.search,302)
 if(path!=='/dashboard'&&path!=='/admin')return
 if(!['GET','HEAD'].includes(event.method))return
 setHeader(event,'Cache-Control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,IMED_PREFIX+'/login?next=dashboard',302)
 if(path==='/admin')return sendRedirect(event,'/dashboard',302)
})
