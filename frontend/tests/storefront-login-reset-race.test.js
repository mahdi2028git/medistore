import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

const dbSource=readFileSync(new URL('../server/utils/db.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
const loginSource=readFileSync(new URL('../server/api/login.post.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export default /m,'return ')

test('password reset between verification and insert cannot mint a stale session',async()=>{
 const store=new DatabaseSync(':memory:')
 store.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,role TEXT,name TEXT,password_hash TEXT,salt TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id INTEGER,expires_at TEXT); INSERT INTO users VALUES (1,'pilot@example.com','customer','Pilot','old-hash','old-salt'); INSERT INTO sessions VALUES ('prior',1,'9999-12-31');")
 const wrap=(query,params=[])=>({bind:(...v)=>wrap(query,v),first:async()=>store.prepare(query).get(...params),run:async()=>({meta:{changes:Number(store.prepare(query).run(...params).changes)}})})
 const db={prepare:query=>wrap(query)}
 const event={context:{cloudflare:{env:{DB:db}}}}
 const cookies=[]
 const error=value=>Object.assign(new Error(value.statusMessage),value)
 const {createSession}=Function('setCookie','createError',dbSource+';return {createSession}')((_e,_name,token)=>cookies.push(token),error)
 const make=verify=>Function('defineEventHandler','setHeader','readBody','getDB','createError','verifyPassword','createSession',loginSource)(fn=>fn,()=>{},async()=>({email:'pilot@example.com',password:'test-password'}),()=>db,error,verify,createSession)
 const stale=make(async(_password,salt,hash)=>{
  assert.deepEqual([salt,hash],['old-salt','old-hash'])
  store.exec("BEGIN; UPDATE users SET password_hash='new-hash',salt='new-salt' WHERE id=1; DELETE FROM sessions WHERE user_id=1; COMMIT;")
  return true
 })
 await assert.rejects(stale(event),{statusCode:401})
 assert.equal(store.prepare('SELECT count(*) n FROM sessions').get().n,0)
 assert.equal(cookies.length,0)
 const current=make(async(_password,salt,hash)=>salt==='new-salt'&&hash==='new-hash')
 assert.deepEqual(await current(event),{user:{id:1,name:'Pilot',email:'pilot@example.com',role:'customer'}})
 assert.equal(store.prepare('SELECT count(*) n FROM sessions').get().n,1)
 assert.equal(cookies.length,1)
})
