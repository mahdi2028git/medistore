import {classifyCustomerIdentifier} from '../../utils/customer-identifier.mjs'
export const lanes=['todo','doing','review','done']
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
const idOk=v=>typeof v==='string'&&/^[a-z0-9-]{1,48}$/.test(v)
const dateOk=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
// Delegation is a separate explicit owner grant, never a storefront role.
export const staffDelegationSchema="CREATE TABLE IF NOT EXISTS planning_staff_delegation_v1 (user_id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('ceo','technical','planning_manager')), scope TEXT NOT NULL CHECK(scope IN ('workshop1','workshop2','both')))"
export const staffDelegationAuditSchema="CREATE TABLE IF NOT EXISTS planning_staff_delegation_audit_v1 (audit_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, old_scope TEXT, new_scope TEXT)"
export const teamSchema=[
 "CREATE TABLE IF NOT EXISTS planning_team_members (user_id INTEGER PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('pending','active','revoked')), created_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS planning_daily_profiles (user_id INTEGER PRIMARY KEY, affiliation TEXT NOT NULL CHECK(affiliation IN ('workshop1','workshop2','office')))",
 "CREATE TABLE IF NOT EXISTS planning_daily_roles (user_id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('ordinary','tailor','workshop_lead','warehouse','warehouse_manager','technical','accounting','planning_manager')))",
 "CREATE TABLE IF NOT EXISTS planning_sales_staff (user_id INTEGER PRIMARY KEY)",
 "CREATE TABLE IF NOT EXISTS planning_daily_work (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, affiliation TEXT NOT NULL CHECK(affiliation IN ('workshop1','workshop2','office')), day TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('todo','doing','done')), quantity REAL, unit TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS planning_daily_work_owner ON planning_daily_work(user_id,day,created_at)",
 "CREATE INDEX IF NOT EXISTS planning_daily_work_filter ON planning_daily_work(affiliation,day,created_at)",
 "CREATE TABLE IF NOT EXISTS planning_team_boards (id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS planning_team_cards (id TEXT PRIMARY KEY, board_id TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS planning_team_cards_board ON planning_team_cards(board_id,archived,updated_at)",
 "INSERT OR IGNORE INTO planning_team_boards (id,title,created_at) VALUES ('saba','کارهای تیم صبا','2000-01-01')",staffDelegationSchema,staffDelegationAuditSchema
]
const canRead=a=>a.admin||a.status==='active'
const actor=a=>a.admin?{id:'admin',name:'مدیر صبا'}:{id:String(a.user.id),name:a.user.name}
const now=()=>new Date().toISOString()
const unpack=r=>({...JSON.parse(r.payload),id:r.id,revision:r.revision,archived:!!r.archived})
const publicStatus=a=>({status:a.status,user:actor(a)})

const dailyUnits=['workshop1','workshop2','office']
const dailyRoles=['ordinary','tailor','workshop_lead','warehouse','warehouse_manager','technical','accounting','planning_manager','sales_manager']
const ownerRoles=[...dailyRoles,'ceo']
const delegatorRoles=['ceo','technical','planning_manager']
const delegatedRoles=['ordinary','tailor','workshop_lead']
const delegationScopes=['workshop1','workshop2','both']
const scopeWorkshops=scope=>scope==='both'?['workshop1','workshop2']:['workshop1','workshop2'].includes(scope)?[scope]:[]
const scopeNumbers=scope=>scopeWorkshops(scope).map(x=>x==='workshop1'?'1':'2')
const designationMatch=(d,r,p,s)=>"("+s+".user_id IS NULL AND (("+d+".role='ceo' AND "+r+".role='ordinary' AND "+p+".affiliation='office') OR ("+d+".role IN ('technical','planning_manager') AND "+r+".role="+d+".role)))"
async function dailyRole(a){return a.admin?'admin':(await a.db.prepare("SELECT CASE WHEN s.user_id IS NOT NULL THEN 'sales_manager' ELSE COALESCE(r.role,'ordinary') END AS role FROM planning_team_members m LEFT JOIN planning_daily_roles r ON r.user_id=m.user_id LEFT JOIN planning_sales_staff s ON s.user_id=m.user_id WHERE m.user_id=?").bind(a.user.id).first())?.role||'ordinary'}
// Only trusted authentication records count; a typed/registered email alone does not.
async function verifiedStaffPredicate(db,knownTables=null){
 const tables=knownTables??new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('customer_email_verified','customer_google_identities','sms_customer_phones')").all()).results.map(r=>r.name)),p=[]
 if(tables.has('customer_email_verified'))p.push("EXISTS(SELECT 1 FROM customer_email_verified e WHERE e.user_id=u.id AND e.email=u.email AND e.verified_at>0)")
 if(tables.has('customer_google_identities'))p.push("EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id AND g.email=u.email)")
 if(tables.has('sms_customer_phones'))p.push("EXISTS(SELECT 1 FROM sms_customer_phones s WHERE s.user_id=u.id)")
 return "u.role='customer' AND ("+(p.join(' OR ')||'0')+")"
}
// Exact contact lookup is owner-only and performed in the POST body, not a URL.
// Verification must be for the searched contact itself: a different verified email
// cannot validate a typed phone, nor a verified phone validate an unverified email.
async function verifiedContactMatch(db,value){
 if(typeof value!=='string'||value.length>254)fail(400,'شماره همراه یا ایمیل معتبر وارد کنید.')
 const contact=classifyCustomerIdentifier(value)
 if(!contact)fail(400,'شماره همراه یا ایمیل معتبر وارد کنید.')
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('customer_email_verified','customer_google_identities','sms_customer_phones')").all()).results.map(r=>r.name))
 if(contact.kind==='phone'){
  return tables.has('sms_customer_phones')?{where:"u.role='customer' AND EXISTS(SELECT 1 FROM sms_customer_phones s WHERE s.user_id=u.id AND s.mobile=?)",args:[contact.value],hint:'••••'+contact.value.slice(-4)}:{where:'0',args:[],hint:null}
 }
 const email=contact.value.toLowerCase(),proof=[]
 if(email.endsWith('@sms.meditoos.invalid'))return {where:'0',args:[],hint:null}
 if(tables.has('customer_email_verified'))proof.push("EXISTS(SELECT 1 FROM customer_email_verified e WHERE e.user_id=u.id AND e.email=u.email AND e.verified_at>0)")
 if(tables.has('customer_google_identities'))proof.push("EXISTS(SELECT 1 FROM customer_google_identities g WHERE g.user_id=u.id AND g.email=u.email)")
 return proof.length?{where:"u.role='customer' AND u.email=? AND ("+proof.join(' OR ')+")",args:[email],hint:email}:{where:'0',args:[],hint:null}
}
async function staffContactAction(a,b){
 if(!a.admin)fail(403,'دسترسی مدیر صبا لازم است.')
 const db=a.db,match=await verifiedContactMatch(db,b.contact)
 const find=async()=>await db.prepare("SELECT u.id,u.name,m.state FROM users u LEFT JOIN planning_team_members m ON m.user_id=u.id WHERE "+match.where+" LIMIT 1").bind(...match.args).first()
 const found=await find()
 if(b.action==='staff-find')return {found:found?{id:found.id,name:found.name,state:found.state??null,contactHint:match.hint}:null}
 if(!Number.isSafeInteger(b.userId)||b.userId<1||!found||found.id!==b.userId)fail(409,'حساب تأییدشده تغییر کرده یا پیدا نشد؛ دوباره جستجو کنید.')
 // Idempotent: add pending only, never reactivate a revoked member or alter a role.
 // Recheck identity/contact at the write with a bound predicate to prevent stale lookup.
 if(!found.state)await db.prepare("INSERT OR IGNORE INTO planning_team_members(user_id,state,created_at) SELECT u.id,'pending',? FROM users u WHERE u.id=? AND "+match.where).bind(now(),b.userId,...match.args).run()
 const after=await find()
 if(!after||after.id!==b.userId||!after.state)fail(409,'حساب تأییدشده تغییر کرده؛ دوباره جستجو کنید.')
 return {ok:true,id:after.id,state:after.state}
}
async function staffRows(db){
 const proof=await verifiedStaffPredicate(db)
 const hasPhone=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sms_customer_phones'").first()
 const mobileHint=hasPhone?"(SELECT substr(s.mobile,-4) FROM sms_customer_phones s WHERE s.user_id=u.id)":'NULL'
 return (await db.prepare("SELECT u.id,u.name,"+mobileHint+" AS mobileHint,CASE WHEN u.email LIKE '%@sms.meditoos.invalid' THEN NULL ELSE u.email END email,m.state,p.affiliation,CASE WHEN s.user_id IS NOT NULL THEN 'sales_manager' ELSE COALESCE(g.role,'ordinary') END role,CASE WHEN "+proof+" THEN 1 ELSE 0 END verified FROM planning_team_members m JOIN users u ON u.id=m.user_id LEFT JOIN planning_daily_profiles p ON p.user_id=m.user_id LEFT JOIN planning_daily_roles g ON g.user_id=m.user_id LEFT JOIN planning_sales_staff s ON s.user_id=m.user_id ORDER BY m.state='pending' DESC,m.created_at DESC LIMIT 500").all()).results
}
function validateStaffAssignment(b,owner=false){
 if(!Number.isSafeInteger(b.userId)||b.userId<1||!(owner?ownerRoles:dailyRoles).includes(b.role)||!dailyUnits.includes(b.affiliation)||(b.role==='workshop_lead'&&!['workshop1','workshop2'].includes(b.affiliation))||(['sales_manager','ceo'].includes(b.role)&&b.affiliation!=='office')||(b.role==='ceo'&&!delegationScopes.includes(b.delegateScope)))fail(400,'نقش یا محل فعالیت معتبر نیست.')
 if(b.delegateScope!=null&&(!owner||!delegatorRoles.includes(b.role)||!delegationScopes.includes(b.delegateScope)))fail(400,'محدوده مدیریت کارکنان معتبر نیست.')
}
// Both staff management entry points use the same role/scope writes.
function staffAssignmentTasks(db,b,guard,guardArgs,activate,delegateScope){
 const role=['sales_manager','ceo'].includes(b.role)?'ordinary':b.role
 const tasks=[
  db.prepare('INSERT INTO planning_daily_profiles (user_id,affiliation) SELECT ?,? WHERE '+guard+' ON CONFLICT(user_id) DO UPDATE SET affiliation=excluded.affiliation').bind(b.userId,b.affiliation,...guardArgs),
  db.prepare('INSERT INTO planning_daily_roles (user_id,role) SELECT ?,? WHERE '+guard+' ON CONFLICT(user_id) DO UPDATE SET role=excluded.role').bind(b.userId,role,...guardArgs),
  b.role==='sales_manager'?db.prepare('INSERT OR IGNORE INTO planning_sales_staff(user_id) SELECT ? WHERE '+guard).bind(b.userId,...guardArgs):db.prepare('DELETE FROM planning_sales_staff WHERE user_id=? AND '+guard).bind(b.userId,...guardArgs)
 ]
 if(activate)tasks.push(db.prepare("UPDATE planning_team_members SET state='active' WHERE user_id=? AND "+guard).bind(b.userId,...guardArgs))
 if(delegateScope!==undefined)tasks.push(delegateScope===null?db.prepare("DELETE FROM planning_staff_delegation_v1 WHERE user_id=? AND "+guard).bind(b.userId,...guardArgs):db.prepare("INSERT INTO planning_staff_delegation_v1(user_id,role,scope) SELECT ?,?,? WHERE "+guard+" ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,scope=excluded.scope").bind(b.userId,b.role,delegateScope,...guardArgs))
 return tasks
}
async function assignStaff(a,b,activate=false){
 if(!a.admin)fail(403,'تعیین دسترسی فقط با مدیر صباست.')
 validateStaffAssignment(b)
 const db=a.db,proof=await verifiedStaffPredicate(db),guard="EXISTS(SELECT 1 FROM users u JOIN planning_team_members m ON m.user_id=u.id WHERE u.id=? AND "+proof+")"
 const present=await db.prepare('SELECT user_id FROM planning_team_members WHERE user_id=?').bind(b.userId).first()
 if(!present)fail(404,'درخواست عضویت پیدا نشد.')
 if(await db.prepare("SELECT user_id FROM planning_staff_delegation_v1 WHERE user_id=?").bind(b.userId).first())fail(409,'برای تغییر این مسئولیت از مدیریت کاربران استفاده کنید.')
 const results=await db.batch(staffAssignmentTasks(db,b,guard,[b.userId],activate))
 if(!results[0]?.meta?.changes||!results[1]?.meta?.changes||(activate&&!results[3]?.meta?.changes))fail(409,'ابتدا شماره همراه یا ایمیل این حساب باید تأیید شود.')
 return {ok:true}
}
export const staffRoleAuditSchema="CREATE TABLE IF NOT EXISTS planning_staff_role_audit_v1 (id TEXT PRIMARY KEY, changed_at TEXT NOT NULL, actor TEXT NOT NULL, user_id INTEGER NOT NULL, action TEXT NOT NULL, old_state TEXT, old_role TEXT, old_affiliation TEXT, new_state TEXT NOT NULL, new_role TEXT, new_affiliation TEXT)"
// Verified designation must match the current active account, role and affiliation.
export async function readProductionStaffDelegation(a){
 if(a.admin||a.status!=='active'||a.user?.role!=='customer'||!Number.isSafeInteger(a.user?.id))return null
 const db=a.db
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('planning_staff_delegation_v1','customer_email_verified','customer_google_identities','sms_customer_phones')").all()).results.map(r=>r.name))
 if(!tables.has('planning_staff_delegation_v1'))return null
 const proof=await verifiedStaffPredicate(db,tables)
 const d=await db.prepare("SELECT d.role,d.scope FROM planning_staff_delegation_v1 d JOIN users u ON u.id=d.user_id JOIN planning_team_members m ON m.user_id=u.id LEFT JOIN planning_daily_roles r ON r.user_id=u.id LEFT JOIN planning_daily_profiles p ON p.user_id=u.id LEFT JOIN planning_sales_staff s ON s.user_id=u.id WHERE u.id=? AND m.state='active' AND "+proof+" AND "+designationMatch('d','r','p','s')).bind(a.user.id).first()
 if(!d||!delegatorRoles.includes(d.role)||!scopeWorkshops(d.scope).length)return null
 return {role:d.role,scope:d.scope,workshops:scopeWorkshops(d.scope),allowed:scopeNumbers(d.scope)}
}
const currentDelegationGate=proof=>"EXISTS(SELECT 1 FROM users au JOIN planning_team_members am ON am.user_id=au.id JOIN planning_staff_delegation_v1 ad ON ad.user_id=au.id LEFT JOIN planning_daily_profiles ap ON ap.user_id=au.id LEFT JOIN planning_daily_roles ar ON ar.user_id=au.id LEFT JOIN planning_sales_staff asa ON asa.user_id=au.id WHERE au.id=? AND am.state='active' AND ad.role=? AND ad.scope=? AND "+proof.replace(/\bu\./g,'au.')+" AND "+designationMatch('ad','ar','ap','asa')+")"
async function scopedStaffPermission(a){
 if(a.admin)return {role:'owner-admin',scope:'both',workshops:['workshop1','workshop2'],allowed:['1','2']}
 const permission=await readProductionStaffDelegation(a)
 if(!permission)fail(403,'دسترسی مدیریت کارکنان تولید لازم است.')
 return permission
}
// This directory is deliberately limited to actual workshop applicants and staff.
// No customer accounts, email addresses, phone numbers, order/finance data or other roles.
export async function listScopedProductionStaff(a,query={}){
 const permission=await scopedStaffPermission(a),db=a.db
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('planning_staff_delegation_v1','customer_email_verified','customer_google_identities','sms_customer_phones')").all()).results.map(x=>x.name))
 const hasDesignation=tables.has('planning_staff_delegation_v1')
 const proof=await verifiedStaffPredicate(db,tables)
 const q=typeof query.q==='string'?query.q.trim().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).slice(0,100):''
 const pageSize=25,requested=Number.isSafeInteger(query.page)&&query.page>0?Math.min(query.page,1000000):1
 const args=[...permission.workshops]
 const from=" FROM planning_team_members m JOIN users u ON u.id=m.user_id JOIN planning_daily_profiles p ON p.user_id=u.id LEFT JOIN planning_daily_roles r ON r.user_id=u.id LEFT JOIN planning_sales_staff s ON s.user_id=u.id "+(hasDesignation?"LEFT JOIN planning_staff_delegation_v1 d ON d.user_id=u.id ":"")+"WHERE u.role='customer' AND s.user_id IS NULL "+(hasDesignation?"AND d.user_id IS NULL ":"")+"AND COALESCE(r.role,'ordinary') IN ('ordinary','tailor','workshop_lead') AND m.state IN ('pending','active','revoked') AND p.affiliation IN ("+permission.workshops.map(()=>'?').join(',')+")"+(!a.admin?" AND u.id<>? AND "+currentDelegationGate(proof):"")+(q?" AND (instr(u.name,?)>0 OR CAST(u.id AS TEXT)=?)":"")
 if(!a.admin)args.push(a.user.id,a.user.id,permission.role,permission.scope)
 if(q)args.push(q,q)
 const total=Number((await db.prepare("SELECT COUNT(*) AS n"+from).bind(...args).first())?.n)||0
 const page=Math.min(requested,Math.max(1,Math.ceil(total/pageSize)))
 const rows=(await db.prepare("SELECT u.id,u.name,m.state AS staffState,COALESCE(r.role,'ordinary') AS staffRole,p.affiliation AS staffAffiliation,(CASE WHEN "+proof+" THEN 1 ELSE 0 END) AS verified"+from+" ORDER BY m.state='pending' DESC,u.id DESC LIMIT ? OFFSET ?").bind(...args,pageSize,(page-1)*pageSize).all()).results.map(r=>({...r,verified:Boolean(r.verified)}))
 return {rows,total,page,pageSize,role:permission.role,workshops:permission.workshops}
}
// Unlike public account roles, these are scoped staff memberships. Never update users,
// credentials, identity records, or owner/admin privileges. Every mutation is gated on
// the current snapshot and an audit row inserted in the SAME atomic D1 batch.
export async function writeOwnerDirectoryStaff(a,b){return writeDirectoryStaff(a,b,false)}
export async function writeScopedProductionStaff(a,b){return writeDirectoryStaff(a,b,true)}
async function writeDirectoryStaff(a,b,scoped){
 if(!scoped&&!a.admin)fail(403,'دسترسی مدیر صبا لازم است.')
 const permission=scoped?await scopedStaffPermission(a):null
 if(!b||typeof b!=='object'||Array.isArray(b)||!Number.isSafeInteger(b.userId)||b.userId<1||!['enroll','assign','revoke'].includes(b.action)||b.confirmed!==true)fail(400,'درخواست یا تأیید معتبر نیست.')
 const e=b.expected,expectedScope=e?.delegateScope??null
 if(!e||!['active','pending','revoked',null].includes(e.state)||![...ownerRoles,null].includes(e.role)||![...dailyUnits,null].includes(e.affiliation)||![...delegationScopes,null].includes(expectedScope)||(!e.state&&(e.role!==null||e.affiliation!==null||expectedScope!==null)))fail(400,'وضعیت فعلی حساب معتبر نیست.')
 if(b.action==='enroll'&&e.state!==null||b.action==='assign'&&e.state===null||b.action==='revoke'&&!['pending','active'].includes(e.state))fail(409,'ابتدا فهرست را به‌روز کنید.')
 if(scoped&&(
  b.action==='enroll'||b.userId===a.user?.id||!delegatedRoles.includes(e.role)||expectedScope!==null||!permission.workshops.includes(e.affiliation)||
  (b.action==='assign'&&(!delegatedRoles.includes(b.role)||!permission.workshops.includes(b.affiliation)||b.delegateScope!=null))
 ))fail(403,'فقط مسئولیت کارکنان تولید در محدوده مجاز قابل تغییر است.')
 if(b.action==='assign')validateStaffAssignment(b,!scoped)
 const db=a.db,proof=await verifiedStaffPredicate(db)
 // Only membership/profile/role and audits, not the retired task workspace.
 await db.batch([...teamSchema.slice(0,4),staffRoleAuditSchema,staffDelegationSchema,staffDelegationAuditSchema].map(sql=>db.prepare(sql)))
 const audit=crypto.randomUUID(),time=now(),targetState=b.action==='enroll'?'pending':b.action==='assign'?'active':'revoked'
 const oldRole="CASE WHEN m.user_id IS NULL THEN NULL WHEN s.user_id IS NOT NULL THEN 'sales_manager' WHEN d.role='ceo' AND r.role='ordinary' AND p.affiliation='office' THEN 'ceo' ELSE COALESCE(r.role,'ordinary') END"
 const oldAffiliation="CASE WHEN m.user_id IS NULL THEN NULL ELSE p.affiliation END"
 const targetRole=b.action==='assign'?b.role:b.action==='enroll'?'ordinary':e.role
 const targetAffiliation=b.action==='assign'?b.affiliation:b.action==='enroll'?null:e.affiliation
 const targetScope=b.action==='assign'?(b.delegateScope??null):b.action==='enroll'?null:expectedScope
 const check=b.action==='revoke'?"u.role='customer'":proof
 // Check delegated privileges again INSIDE the atomic audit write, not just
 // on earlier list/read. A concurrent revocation or scope change blocks it.
 let scopedGate='',scopeArgs=[]
 if(scoped){
  scopedGate=" AND d.user_id IS NULL AND s.user_id IS NULL AND COALESCE(r.role,'ordinary') IN ('ordinary','tailor','workshop_lead') AND p.affiliation IN ("+permission.workshops.map(()=>'?').join(',')+")"
  scopeArgs.push(...permission.workshops)
  if(!a.admin){
   scopedGate+=" AND u.id<>? AND "+currentDelegationGate(proof)
   scopeArgs.push(a.user.id,a.user.id,permission.role,permission.scope)
  }
 }
 const actorKey=a.admin?'owner-admin':'production-'+permission.role+':'+a.user.id
 const insertAudit=db.prepare("INSERT INTO planning_staff_role_audit_v1(id,changed_at,actor,user_id,action,old_state,old_role,old_affiliation,new_state,new_role,new_affiliation) SELECT ?,?,?,u.id,?,m.state,"+oldRole+","+oldAffiliation+",?,?,? FROM users u LEFT JOIN planning_team_members m ON m.user_id=u.id LEFT JOIN planning_daily_roles r ON r.user_id=u.id LEFT JOIN planning_daily_profiles p ON p.user_id=u.id LEFT JOIN planning_sales_staff s ON s.user_id=u.id LEFT JOIN planning_staff_delegation_v1 d ON d.user_id=u.id WHERE u.id=? AND "+check+" AND m.state IS ? AND ("+oldRole+") IS ? AND ("+oldAffiliation+") IS ? AND d.scope IS ?"+scopedGate).bind(audit,time,actorKey,b.action,targetState,targetRole,targetAffiliation,b.userId,e.state,e.role,e.affiliation,expectedScope,...scopeArgs)
 const guard="EXISTS(SELECT 1 FROM planning_staff_role_audit_v1 WHERE id=?)"
 const tasks=[insertAudit,db.prepare("INSERT INTO planning_staff_delegation_audit_v1(audit_id,user_id,old_scope,new_scope) SELECT ?,?,?,? WHERE "+guard).bind(audit,b.userId,expectedScope,targetScope,audit)]
 if(b.action==='enroll')tasks.push(db.prepare("INSERT INTO planning_team_members(user_id,state,created_at) SELECT ?,'pending',? WHERE "+guard).bind(b.userId,time,audit))
 else if(b.action==='assign')tasks.push(...staffAssignmentTasks(db,b,guard,[audit],true,targetScope))
 else tasks.push(db.prepare("UPDATE planning_team_members SET state='revoked' WHERE user_id=? AND "+guard).bind(b.userId,audit))
 const result=await db.batch(tasks)
 if(!result[0]?.meta?.changes)fail(409,'وضعیت یا تأیید حساب تغییر کرده است. فهرست را به‌روز کنید و دوباره تلاش کنید.')
 return {ok:true,id:b.userId,state:targetState}
}
const dailyStatus=['todo','doing','done']
async function dailyProfile(a){
 if(a.admin)return '';
 const row=await a.db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(a.user.id).first()
 return row?.affiliation||''
}
async function readDaily(a,q){
 if(!canRead(a))fail(403,'دسترسی به میز کار هنوز فعال نشده است.')
 const role=await dailyRole(a),affiliation=await dailyProfile(a)
 const lead=role==='workshop_lead'&&['workshop1','workshop2'].includes(affiliation)
 const team=a.admin||role==='planning_manager'||lead
 const filters=[],values=[]
 if(!team){filters.push("d.user_id=? AND EXISTS (SELECT 1 FROM planning_team_members m WHERE m.user_id=d.user_id AND m.state='active')");values.push(a.user.id)}
 else if(lead){filters.push('d.affiliation=?');values.push(affiliation)}
 else if(q.affiliation){if(!dailyUnits.includes(q.affiliation))fail(400,'محل فعالیت معتبر نیست.');filters.push('d.affiliation=?');values.push(q.affiliation)}
 if(q.day){if(typeof q.day!=='string'||!dateOk(q.day))fail(400,'تاریخ معتبر نیست.');filters.push('d.day=?');values.push(q.day)}
 const query='SELECT d.id,d.day,d.title,d.status,d.quantity,d.unit,d.note,d.affiliation'+(team?',u.name AS name':'')+' FROM planning_daily_work d '+(team?'JOIN users u ON u.id=d.user_id ':'')+(filters.length?'WHERE '+filters.join(' AND ')+' ':'')+'ORDER BY d.day DESC,d.created_at DESC,d.id LIMIT 101';
 const rows=(await a.db.prepare(query).bind(...values).all()).results
 return {daily:true,affiliation,role,team,canFilter:team&&!lead,entries:rows.slice(0,100),truncated:rows.length>100}
}
async function writeDaily(a,b){
 if(b.action==='daily-role')return assignStaff(a,b)
 if(a.admin||a.status!=='active')fail(403,'ثبت گزارش مخصوص اعضای تأییدشدهٔ صبا است.')
 const db=a.db
 if(b.action==='affiliation')fail(403,'تغییر محل فعالیت فقط با مدیر صباست.')
 const affiliation=await dailyProfile(a)
 if(!affiliation)fail(400,'ابتدا محل فعالیت را مشخص کنید.')
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const day=b.day,title=clean(b.title,160),note=clean(b.note,1000),unit=clean(b.unit,40),quantity=b.quantity===null||b.quantity===''?null:b.quantity;
 if(typeof day!=='string'||!day||!dateOk(day)||day>today||!title||!dailyStatus.includes(b.status)||typeof b.id!=='string'||!/^[a-f0-9-]{36}$/i.test(b.id))fail(400,'تاریخ، عنوان یا وضعیت گزارش معتبر نیست.')
 if(quantity!==null&&(typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<0||quantity>1e9||!unit)||quantity===null&&unit)fail(400,'مقدار و واحد را با هم و به‌شکل معتبر وارد کنید.')
 const r=await db.prepare("INSERT OR IGNORE INTO planning_daily_work (id,user_id,affiliation,day,title,status,quantity,unit,note,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM planning_team_members WHERE user_id=? AND state='active')").bind(b.id,a.user.id,affiliation,day,title,b.status,quantity,unit,note,now(),a.user.id).run()
 if(!r.meta.changes&&!(await db.prepare('SELECT id FROM planning_daily_work WHERE id=? AND user_id=? AND day=? AND title=? AND status=? AND quantity IS ? AND unit=? AND note=?').bind(b.id,a.user.id,day,title,b.status,quantity,unit,note).first()))fail(409,'گزارش درج نشد یا شناسهٔ آن با درخواست دیگری همخوان نیست.')
 return {ok:true}
}

export async function readPlanning(a,query){
 if(query.staff==='1'){if(!a.admin)fail(403,'دسترسی مدیر صبا لازم است.');return {staff:await staffRows(a.db)}}
 if(query.daily==='1')return readDaily(a,query)
 const out=publicStatus(a)
 if(!canRead(a))return out
 const db=a.db
 const boards=(await db.prepare('SELECT id,title FROM planning_team_boards ORDER BY created_at,id LIMIT 100').all()).results
 const board=boards.find(b=>b.id===query.board)||boards[0]
 const archive=query.archive==='1'?1:0
 const rows=(await db.prepare('SELECT id,payload,revision,archived FROM planning_team_cards WHERE board_id=? AND archived=? ORDER BY updated_at DESC,id LIMIT 501').bind(board.id,archive).all()).results
 const members=(await db.prepare("SELECT users.id,users.name FROM planning_team_members m JOIN users ON users.id=m.user_id WHERE m.state='active' ORDER BY users.name,users.id LIMIT 500").all()).results
 out.boards=boards;out.board=board.id;out.cards=rows.slice(0,500).map(unpack);out.truncated=rows.length>500
 out.members=[{id:'admin',name:'مدیر صبا'},...members.map(m=>({...m,id:String(m.id)}))]
 if(a.admin)out.requests=await staffRows(db)
 return out
}

export function validatedCard(input){
 if(!input||typeof input!=='object')fail(400,'مشخصات کارت معتبر نیست.')
 const title=clean(input.title,160),due=clean(input.due,10)
 if(!title||!lanes.includes(input.status)||!['normal','high','urgent'].includes(input.priority)||!dateOk(due))fail(400,'عنوان، مهلت، اولویت یا وضعیت معتبر نیست.')
 const labels=Array.isArray(input.labels)?[...new Set(input.labels.slice(0,8).map(x=>clean(x,32)).filter(Boolean))]:[]
 const checklist=Array.isArray(input.checklist)?input.checklist.slice(0,40).map(x=>({text:clean(x?.text,140),done:x?.done===true})).filter(x=>x.text):[]
 const links=Array.isArray(input.links)?[...new Set(input.links.slice(0,10).map(v=>clean(v,700)).filter(v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}))]:[]
 return {title,description:clean(input.description,4000),status:input.status,priority:input.priority,due,assignee:clean(input.assignee,32),unit:clean(input.unit,60),labels,checklist,links}
}

export async function writePlanning(a,b){
 if(!b||typeof b!=='object')fail(400,'درخواست نامعتبر است.')
 if(['staff-find','staff-enroll'].includes(b.action))return staffContactAction(a,b)
 if(b.action==='staff-assign')return assignStaff(a,b,true)
 if(['daily-create','affiliation','daily-role'].includes(b.action))return writeDaily(a,b)
 const db=a.db,time=now()
 if(b.action==='join'){
  if(a.admin||a.status==='revoked')fail(403,'دسترسی این حساب به میز کار فعال نیست.')
  if(b.affiliation!==undefined){
   if(!dailyUnits.includes(b.affiliation))fail(400,'محل فعالیت را انتخاب کنید.')
   await db.batch([db.prepare("INSERT OR IGNORE INTO planning_team_members (user_id,state,created_at) VALUES (?,'pending',?)").bind(a.user.id,time),db.prepare("INSERT INTO planning_daily_profiles (user_id,affiliation) SELECT ?,? WHERE EXISTS(SELECT 1 FROM planning_team_members WHERE user_id=? AND state='pending') ON CONFLICT(user_id) DO UPDATE SET affiliation=excluded.affiliation").bind(a.user.id,b.affiliation,a.user.id)])
   return {ok:true}
  }
  await db.prepare("INSERT OR IGNORE INTO planning_team_members (user_id,state,created_at) VALUES (?,'pending',?)").bind(a.user.id,time).run()
  return {ok:true}
 }
 if(!canRead(a))fail(403,'دسترسی به میز کار هنوز فعال نشده است.')
 if(b.action==='member'){
  if(!a.admin)fail(403,'فقط مدیر می‌تواند دسترسی اعضا را تغییر دهد.')
  if(!Number.isSafeInteger(b.userId)||!['active','revoked'].includes(b.state))fail(400,'عضو یا وضعیت نامعتبر است.')
  if(await db.prepare("SELECT user_id FROM planning_staff_delegation_v1 WHERE user_id=?").bind(b.userId).first())fail(409,'برای تغییر این مسئولیت از مدیریت کاربران استفاده کنید.')
  const proof=await verifiedStaffPredicate(db)
  const gate=b.state==='active'?" AND EXISTS(SELECT 1 FROM users u WHERE u.id=planning_team_members.user_id AND "+proof+")":''
  const r=await db.prepare('UPDATE planning_team_members SET state=? WHERE user_id=?'+gate).bind(b.state,b.userId).run()
  if(!r.meta.changes)fail(b.state==='active'?409:404,b.state==='active'?'ابتدا شماره همراه یا ایمیل این حساب باید تأیید شود.':'درخواست عضویت پیدا نشد.')
  return {ok:true}
 }
 if(b.action==='board'){
  if(!a.admin)fail(403,'ساخت تابلو با مدیر است.')
  const title=clean(b.title,100)
  if(!title)fail(400,'نام تابلو را وارد کنید.')
  const id=crypto.randomUUID()
  const r=await db.prepare('INSERT INTO planning_team_boards (id,title,created_at) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM planning_team_boards)<100').bind(id,title,time).run()
  if(!r.meta.changes)fail(409,'سقف تعداد تابلوها تکمیل شده است.')
  return {ok:true,id}
 }
 if(!idOk(b.boardId)||!(await db.prepare('SELECT id FROM planning_team_boards WHERE id=?').bind(b.boardId).first()))fail(404,'تابلو پیدا نشد.')
 if(b.action==='create'){
  const card=validatedCard(b.card),id=crypto.randomUUID()
  await checkAssignee(db,card.assignee)
  const r=await db.prepare('INSERT INTO planning_team_cards (id,board_id,payload,revision,archived,updated_at) SELECT ?,?,?,1,0,? WHERE (SELECT COUNT(*) FROM planning_team_cards WHERE board_id=? AND archived=0)<500').bind(id,b.boardId,JSON.stringify({...card,creator:actor(a),createdAt:time,comments:[]}),time,b.boardId).run()
  if(!r.meta.changes)fail(409,'تابلو پر است؛ ابتدا چند کارت را بایگانی کنید.')
  return {ok:true,id}
 }
 if(!idOk(b.id)||!Number.isSafeInteger(b.revision)||b.revision<1)fail(400,'شناسه یا نسخهٔ کارت نامعتبر است.')
 const row=await db.prepare('SELECT id,payload,revision,archived FROM planning_team_cards WHERE id=? AND board_id=?').bind(b.id,b.boardId).first()
 if(!row)fail(404,'کارت پیدا نشد.')
 if(row.revision!==b.revision)fail(409,'همکار دیگری کارت را تغییر داده است. تابلو را به‌روز کنید.')
 let card=JSON.parse(row.payload),archived=row.archived
 if(row.archived&&b.action!=='restore')fail(409,'ابتدا کارت را از بایگانی برگردانید.')
 if(b.action==='edit'){
  const update=validatedCard(b.card)
  if(update.assignee!==card.assignee)await checkAssignee(db,update.assignee)
  card={...card,...update}
 }else if(b.action==='move'){
  if(!lanes.includes(b.status))fail(400,'ستون معتبر نیست.')
  card.status=b.status
 }else if(b.action==='comment'){
  const text=clean(b.text,1500)
  if(!text)fail(400,'یادداشت خالی است.')
  if(card.comments.length>=60)fail(409,'سقف یادداشت‌های این کارت پر شده است.')
  card.comments.push({text,at:time,author:actor(a)})
 }else if(b.action==='archive'){archived=1}
 else if(b.action==='restore'){archived=0}
 else fail(400,'عملیات نامعتبر است.')
 const r=await db.prepare('UPDATE planning_team_cards SET payload=?,revision=revision+1,archived=?,updated_at=? WHERE id=? AND board_id=? AND revision=? AND (?=0 OR (SELECT COUNT(*) FROM planning_team_cards WHERE board_id=? AND archived=0)<500)').bind(JSON.stringify(card),archived,time,b.id,b.boardId,b.revision,b.action==='restore'?1:0,b.boardId).run()
 if(!r.meta.changes)fail(409,'کارت تغییر کرده یا تابلو پر است. صفحه را به‌روز کنید.')
 return {ok:true,revision:b.revision+1,comments:b.action==='comment'?card.comments:undefined}
}
async function checkAssignee(db,id){
 if(id==='admin'||!id)return
 if(!/^\d+$/.test(id)||!(await db.prepare("SELECT user_id FROM planning_team_members WHERE user_id=? AND state='active'").bind(Number(id)).first()))fail(400,'مسئول باید عضو فعال میز کار باشد.')
}
