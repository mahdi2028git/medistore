import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {solar,digits,tehranToday} from '../../../shared/saba-survey.mjs'
const kinds=['formula','order-bom','product','consumption','receipt','cut-note']
const norm=s=>digits(s??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
export default defineEventHandler(async event=>{
 if(getMethod(event)!=='GET')throw createError({statusCode:405})
 await requireSabaPlanningManager(event)
 const q=getQuery(event),kind=q.kind??'formula',shop=q.workshop,date=q.date,month=q.month,search=q.search??'',cursor=q.cursor??''
 if(!kinds.includes(kind)||shop!==undefined&&!['1','2'].includes(shop)||date!==undefined&&(typeof date!=='string'||solar(date)!==date||date>tehranToday())||month!==undefined&&(typeof month!=='string'||solar(month+'/01')!==month+'/01'||month>tehranToday().slice(0,7))||typeof search!=='string'||search.length>100||typeof cursor!=='string'||cursor.length>180)throw createError({statusCode:400,statusMessage:'فیلتر معتبر نیست'})
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503})
 const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_sepidar_source_evidence_v2'").first();if(!t)return {rows:[],next:null,kind}
 const where=['kind=?'],args=[kind]
 if(shop){where.push('workshop=?');args.push(shop)}
 if(date){where.push('record_date=?');args.push(date)}else if(month){where.push('record_date>=? AND record_date<=?');args.push(month+'/01',month+'/31')}
 if(search.trim()){const n=norm(search);if(/^\d{7}$/.test(n)){where.push('code=?');args.push(n)}else{where.push("instr(search_key,?)>0");args.push(n)}}
 if(cursor){where.push('id>?');args.push(cursor)}
 const found=await db.prepare("SELECT id,payload FROM saba_sepidar_source_evidence_v2 WHERE "+where.join(' AND ')+" ORDER BY id LIMIT 101").bind(...args).all()
 const rows=[];for(const raw of found.results.slice(0,100)){let r;try{r=JSON.parse(raw.payload)}catch{continue}if(r.id!==raw.id||r.kind!==kind||r.productionEffect!==false||shop&&r.workshop!==shop||date&&r.date!==date)continue;rows.push(r)}
 return {rows,next:found.results.length>100?found.results[99].id:null,kind,productionEffect:false}
})
