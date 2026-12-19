export const lanes=['todo','doing','review','done']
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
const idOk=v=>typeof v==='string'&&/^[a-z0-9-]{1,48}$/.test(v)
const dateOk=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
export const teamSchema=[
 "CREATE TABLE IF NOT EXISTS planning_team_members (user_id INTEGER PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('pending','active','revoked')), created_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS planning_team_boards (id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS planning_team_cards (id TEXT PRIMARY KEY, board_id TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS planning_team_cards_board ON planning_team_cards(board_id,archived,updated_at)",
 "INSERT OR IGNORE INTO planning_team_boards (id,title,created_at) VALUES ('saba','کارهای تیم صبا','2000-01-01')"
]
const canRead=a=>a.admin||a.status==='active'
const actor=a=>a.admin?{id:'admin',name:'مدیر صبا'}:{id:String(a.user.id),name:a.user.name}
const now=()=>new Date().toISOString()
const unpack=r=>({...JSON.parse(r.payload),id:r.id,revision:r.revision,archived:!!r.archived})
const publicStatus=a=>({status:a.status,user:actor(a)})
export async function readPlanning(a,query){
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
 if(a.admin)out.requests=(await db.prepare('SELECT users.id,users.name,users.email,m.state FROM planning_team_members m JOIN users ON users.id=m.user_id ORDER BY m.created_at DESC LIMIT 500').all()).results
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
 const db=a.db,time=now()
 if(b.action==='join'){
  if(a.admin||a.status==='revoked')fail(403,'دسترسی این حساب به میز کار فعال نیست.')
  await db.prepare("INSERT OR IGNORE INTO planning_team_members (user_id,state,created_at) VALUES (?,'pending',?)").bind(a.user.id,time).run()
  return {ok:true}
 }
 if(!canRead(a))fail(403,'دسترسی به میز کار هنوز فعال نشده است.')
 if(b.action==='member'){
  if(!a.admin)fail(403,'فقط مدیر می‌تواند دسترسی اعضا را تغییر دهد.')
  if(!Number.isSafeInteger(b.userId)||!['active','revoked'].includes(b.state))fail(400,'عضو یا وضعیت نامعتبر است.')
  const r=await db.prepare('UPDATE planning_team_members SET state=? WHERE user_id=?').bind(b.state,b.userId).run()
  if(!r.meta.changes)fail(404,'درخواست عضویت پیدا نشد.')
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
