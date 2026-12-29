import {classifyCustomerIdentifier} from '../../utils/customer-identifier.mjs'
// Owner-only directory data: one row per account with separately labeled enrollment.
const tablesAllowed=['sms_customer_phones','customer_email_verified','customer_google_identities','planning_team_members','planning_daily_profiles','planning_daily_roles','planning_sales_staff','planning_staff_delegation_v1']
const digits=s=>s.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15))
const normalize=s=>digits(s.trim().toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک'))
const maskedEmail=email=>{
 if(typeof email!=='string'||email.endsWith('@sms.meditoos.invalid'))return null
 const [name,domain,...rest]=email.split('@')
 if(!name||!domain||rest.length)return null
 return name.slice(0,2)+'•••@'+domain
}
export async function listOwnerAccounts(db,body={}){
 const q=typeof body.q==='string'?normalize(body.q).slice(0,160):'',filter=['all','customer','staff','not_staff','pending'].includes(body.filter)?body.filter:'all'
 const requestedPage=Number.isSafeInteger(body.page)&&body.page>0?Math.min(body.page,1000000):1,pageSize=25
 const present=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ("+tablesAllowed.map(()=>'?').join(',')+")").bind(...tablesAllowed).all()).results.map(x=>x.name))
 const has=x=>present.has(x),phone=has('sms_customer_phones'),email=has('customer_email_verified'),google=has('customer_google_identities'),member=has('planning_team_members'),profile=member&&has('planning_daily_profiles'),role=member&&has('planning_daily_roles'),sales=member&&has('planning_sales_staff'),delegation=member&&has('planning_staff_delegation_v1')
 const joins=[phone?'LEFT JOIN sms_customer_phones s ON s.user_id=u.id':'',member?'LEFT JOIN planning_team_members m ON m.user_id=u.id':'',profile?'LEFT JOIN planning_daily_profiles p ON p.user_id=u.id':'',role?'LEFT JOIN planning_daily_roles r ON r.user_id=u.id':'',sales?'LEFT JOIN planning_sales_staff a ON a.user_id=u.id':'',delegation?'LEFT JOIN planning_staff_delegation_v1 d ON d.user_id=u.id':''].filter(Boolean).join(' ')
 const where=[],args=[]
 if(filter==='customer')where.push("u.role='customer'")
 if(filter==='pending')where.push(member?"u.role='customer' AND m.state='pending'":'0')
 if(filter==='staff')where.push(member?'m.user_id IS NOT NULL':'0')
 if(filter==='not_staff')where.push(member?'m.user_id IS NULL':'1')
 if(q){
  const fields=["lower(replace(replace(u.name,'ي','ی'),'ك','ک'))","CAST(u.id AS TEXT)","lower(CASE WHEN u.email LIKE '%@sms.meditoos.invalid' THEN '' ELSE u.email END)"]
  if(phone)fields.push("COALESCE(s.mobile,'')")
  const identity=classifyCustomerIdentifier(q)
  if(q.includes('@')){where.push(fields[2]+'=?');args.push(q)}
  else if(phone&&identity?.kind==='phone'){where.push('s.mobile=?');args.push(identity.value)}
  else{where.push('('+fields.map(f=>'instr('+f+',?)>0').join(' OR ')+')');args.push(...fields.map(()=>q))}
 }
 const from=' FROM users u '+joins+(where.length?' WHERE '+where.join(' AND '):'')
 const total=Number((await db.prepare('SELECT COUNT(*) AS n'+from).bind(...args).first())?.n)||0
 if(filter==='pending'&&body.countOnly===true)return {total}
 const page=Math.min(requestedPage,Math.max(1,Math.ceil(total/pageSize)))
 const select=["u.id","u.name","u.role AS account_role","CASE WHEN u.email LIKE '%@sms.meditoos.invalid' THEN NULL ELSE u.email END email",
  phone?'substr(s.mobile,-4) AS mobile_hint':'NULL AS mobile_hint',
  email?"EXISTS(SELECT 1 FROM customer_email_verified e WHERE e.user_id=u.id AND e.email=u.email AND e.verified_at>0) AS email_verified":'0 AS email_verified',
  google?"EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id AND g.email=u.email) AS google_linked":'0 AS google_linked',
  member?'m.state AS staff_state':'NULL AS staff_state',profile?'CASE WHEN m.user_id IS NULL THEN NULL ELSE p.affiliation END AS staff_affiliation':'NULL AS staff_affiliation',
  member?"CASE WHEN m.user_id IS NULL THEN NULL "+(sales?"WHEN a.user_id IS NOT NULL THEN 'sales_manager' ":"")+(delegation&&role&&profile?"WHEN d.role='ceo' AND r.role='ordinary' AND p.affiliation='office' THEN 'ceo' ":"")+"ELSE "+(role?"COALESCE(r.role,'ordinary')":"'ordinary'")+" END AS staff_role":'NULL AS staff_role',
  delegation?"CASE WHEN m.user_id IS NULL THEN NULL ELSE d.scope END AS staff_delegation_scope":'NULL AS staff_delegation_scope']
 const result=await db.prepare('SELECT '+select.join(',')+from+' ORDER BY u.id DESC LIMIT ? OFFSET ?').bind(...args,pageSize,(page-1)*pageSize).all()
 const rows=result.results.map(r=>({id:r.id,name:r.name,accountRole:r.account_role,emailHint:maskedEmail(r.email),mobileHint:r.mobile_hint||null,emailVerified:Boolean(r.email_verified||r.google_linked),phoneVerified:Boolean(r.mobile_hint),googleLinked:Boolean(r.google_linked),staffState:r.staff_state??null,staffRole:r.staff_role??null,staffAffiliation:r.staff_affiliation??null,staffDelegationScope:r.staff_delegation_scope??null}))
 return {rows,total,page,pageSize}
}
