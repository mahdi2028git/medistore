import {identity} from '../../utils/planning-team.js'
import {stationAccess} from '../../../shared/saba-cutting.mjs'
import {tehranToday,solar} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store')
 if(getMethod(event)!=='GET')fail(405,'درخواست نامعتبر')
 const actor=await identity(event,false)
 if(!actor?.user?.id)fail(403,'عضو فعال کارگاه لازم است.')
 const db=actor.db,who=actor.user.id
 const role=(await db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role
 const affiliation=(await db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation
 const access=stationAccess(actor,role,affiliation),q=getQuery(event),workshop=q.workshop
 if(typeof workshop!=='string'||!access.allowed.includes(workshop))fail(403,'دسترسی به این کارگاه مجاز نیست.')
 const today=tehranToday(),date=q.date?solar(q.date):today
 if(!date||date>today)fail(400,'تاریخ معتبر نیست.')
 await db.prepare('CREATE TABLE IF NOT EXISTS saba_cutting_daily (id TEXT NOT NULL,user_id INTEGER NOT NULL,day TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,id))').run()
 // Each approval is a final production record; linked reports are not another production record.
 const field=(alias,k)=>"json_extract("+alias+".payload,'$."+k+"')"
 const linked="EXISTS(SELECT 1 FROM saba_cutting_daily a WHERE a.day=d.day AND "+field('a','workshop')+"="+field('d','workshop')+" AND "+field('a','station')+"="+field('d','station')+" AND "+field('a','reportReference')+"="+field('d','reportReference')+" AND "+field('a','recordType')+"='packing-approval')"
 const mode=field('d','recordType'),qty=field('d','approvedCount'),packed=field('d','packedQuantity')
 const group=[field('d','productCode'),field('d','unit')]
 const sql="SELECT "+group[0]+' AS code, MAX('+field('d','productName')+') AS name, '+group[1]+' AS unit'+", SUM(CASE WHEN "+mode+"='packing-approval' THEN "+qty+" END) AS approvedTotal, SUM(CASE WHEN "+mode+"='packing-approval' AND d.day=? THEN "+qty+" END) AS approvedToday, SUM(CASE WHEN "+mode+"='packing-report' AND NOT "+linked+" THEN "+packed+" END) AS pendingTotal, SUM(CASE WHEN "+mode+"='packing-report' AND d.day=? AND NOT "+linked+" THEN "+packed+" END) AS pendingToday FROM saba_cutting_daily d WHERE "+field('d','workshop')+"=? AND d.day<=? AND "+mode+" IN('packing-report','packing-approval') GROUP BY "+group.join(',')+" ORDER BY code,unit"
 const {results:totals}=await db.prepare(sql).bind(today,today,workshop,today).all()
 const fields=['station','productCode','productName','unit','recordType','deliveredCount','packedQuantity','approvedCount']
 const historySql="SELECT "+fields.map(k=>field('d',k)+' AS '+k).join(',')+", CASE WHEN "+mode+"='packing-report' AND "+linked+" THEN 1 ELSE 0 END AS linkedApproved FROM saba_cutting_daily d WHERE d.day=? AND "+field('d','workshop')+"=? ORDER BY created_at DESC,id LIMIT 201"
 const {results:history}=await db.prepare(historySql).bind(date,workshop).all()
 return {source:'website',workshop,today,date,totals,history:history.slice(0,200),historyTruncated:history.length>200}
})
