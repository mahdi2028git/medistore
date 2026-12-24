import {timingSafeEqual} from 'node:crypto'
const collectionName='production_calendar_days_v1'
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}})
function authorized(request,token){
 const candidate=request.headers.get('authorization')||'',wanted='Bearer '+token
 const a=Buffer.from(candidate),b=Buffer.from(wanted)
 return a.length===b.length&&timingSafeEqual(a,b)
}
// Run only on an authorized Mongo-facing backend with TLS, a collection-scoped
// read-only Mongo account, and the same secret token as the Worker gateway adapter.
// Inject an established Mongo database connection; never embed an Atlas URI here.
export function createCalendarGateway(db,token){
 if(!db||typeof token!=='string'||token.length<32)throw Error('Secure gateway configuration required')
 return async request=>{
  if(!authorized(request,token))return json({error:'forbidden'},403)
  const url=new URL(request.url),month=url.searchParams.get('month'),workshop=url.searchParams.get('workshop')
  if(request.method!=='GET'||url.pathname!=='/v1/calendar'||[...url.searchParams.keys()].length!==2||!/^\d{4}\/(0[1-9]|1[0-2])$/.test(month??'')||!['1','2'].includes(workshop))return json({error:'invalid scope'},400)
  try{
   const collection=db.collection(collectionName),projection={_id:0,workshop:1,date:1,orders:1,receipts:1,sourceAsOf:1}
   const [latest,days]=await Promise.all([
    collection.findOne({workshop},{projection:{_id:0,sourceAsOf:1},sort:{date:-1}}),
    collection.find({workshop,date:{$lte:month+'/31'}},{projection}).sort({date:1}).limit(367).toArray()
   ])
   if(!latest?.sourceAsOf||days.length>366)return json({error:'snapshot unavailable'},503)
   return json({schemaVersion:1,month,workshop,asOf:latest.sourceAsOf,days})
  }catch{return json({error:'snapshot unavailable'},503)}
 }
}
