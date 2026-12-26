import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {teamSchema,readPlanning,writePlanning,validatedCard} from '../server/utils/planning-model.js'
globalThis.createError=({statusCode,message})=>Object.assign(new Error(message),{statusCode})

function fixture(){
 const sql=new DatabaseSync(':memory:')
 sql.exec("CREATE TABLE users (id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT DEFAULT 'customer');INSERT INTO users(id,name,email) VALUES (1,'کاربر آزمایشی','test@example.invalid'),(2,'همکار آزمایشی','second@example.invalid');CREATE TABLE customer_email_verified(user_id INTEGER,email TEXT,verified_at INTEGER);INSERT INTO customer_email_verified SELECT id,email,1 FROM users;CREATE TABLE planning_tasks (id TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_at TEXT NOT NULL);INSERT INTO planning_tasks VALUES ('private','{}','today');")
 for(const s of teamSchema)sql.exec(s)
 const db={prepare(q){
  const stmt=sql.prepare(q)
  const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>({meta:stmt.run(...v)})})
  return wrap()
 }}
 return {sql, manager:{db,status:'admin',admin:true},customer:{db,status:'unregistered',admin:false,user:{id:1,name:'کاربر آزمایشی'}},second:{db,status:'active',admin:false,user:{id:2,name:'همکار آزمایشی'}}}
}
const card={title:'تست کارت',description:'تست',unit:'فروش صبا',status:'todo',priority:'high',due:'2027-01-21',assignee:'1',labels:['کارگاه'],checklist:[{text:'بررسی',done:false}]}
const mismatch={statusCode:409}
test('registration, approval, role separation, and revocation without exposing legacy cards',async()=>{
 const {sql,manager,customer}=fixture()
 assert.deepEqual(Object.keys(await readPlanning(customer,{})),['status','user'])
 await assert.rejects(writePlanning(customer,{action:'create'}),{statusCode:403})
 await writePlanning(customer,{action:'join'})
 assert.equal((await readPlanning(manager,{})).requests[0].state,'pending')
 await assert.rejects(writePlanning({...customer,status:'active'},{action:'member',userId:1,state:'active'}),{statusCode:403})
 await writePlanning(manager,{action:'member',userId:1,state:'active'})
 assert.deepEqual((await readPlanning({...customer,status:'active'},{})).cards,[])
 await writePlanning(manager,{action:'member',userId:1,state:'revoked'})
 await assert.rejects(writePlanning({...customer,status:'revoked'},{action:'join'}),{statusCode:403})
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM planning_tasks").get().n,1)
})
test('new board, card assignments, updates, concurrency, comments, archive and restore',async()=>{
 const {manager,customer,second}=fixture()
 await writePlanning(customer,{action:'join'})
 await writePlanning(manager,{action:'member',userId:1,state:'active'})
 const member={...customer,status:'active'}
 const {id:boardId}=await writePlanning(manager,{action:'board',title:'کارگاه ۱'})
 await assert.rejects(writePlanning(member,{action:'board',title:'بدون مجوز'}),{statusCode:403})
 await assert.rejects(writePlanning(member,{action:'create',boardId,card:{...card,assignee:'2'}}),{statusCode:400})
 const {id}=await writePlanning(member,{action:'create',boardId,card})
 assert.equal((await readPlanning(member,{})).cards.length,0)
 let row=(await readPlanning(member,{board:boardId})).cards[0]
 assert.equal(row.creator.id,'1')
 assert.deepEqual(row.checklist,[{text:'بررسی',done:false}])
 const payload={id,boardId,revision:row.revision}
 await assert.rejects(writePlanning(member,{...payload,boardId:'saba',action:'move',status:'doing'}),{statusCode:404})
 await writePlanning(second,{...payload,action:'move',status:'doing'})
 await assert.rejects(writePlanning(member,{...payload,action:'edit',card}),mismatch)
 row=(await readPlanning(member,{board:boardId})).cards[0]
 assert.equal(row.status,'doing')
 await writePlanning(second,{...payload,revision:row.revision,action:'comment',text:'پیگیری'})
 row=(await readPlanning(member,{board:boardId})).cards[0]
 assert.equal(row.comments[0].author.id,'2')
 await writePlanning(member,{...payload,revision:row.revision,action:'archive'})
 assert.equal((await readPlanning(member,{board:boardId})).cards.length,0)
 row=(await readPlanning(member,{board:boardId,archive:'1'})).cards[0]
 assert.ok(row.archived)
 await assert.rejects(writePlanning(member,{...payload,revision:row.revision,action:'move',status:'done'}),mismatch)
 await writePlanning(member,{...payload,revision:row.revision,action:'restore'})
 assert.equal((await readPlanning(member,{board:boardId})).cards[0].archived,false)
})
test('only valid dates, unique tags, and secure reference links',()=>{
 assert.throws(()=>validatedCard({...card,due:'2027-02-31'}),{statusCode:400})
 const clean=validatedCard({...card,labels:['برش','برش',''],links:['javascript:alert(1)','http://example.test','https://user:pass@example.test','https://example.test/doc']})
 assert.deepEqual(clean.links,['https://example.test/doc'])
 assert.deepEqual(clean.labels,['برش'])
})
