import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {pbkdf2Sync} from 'node:crypto'
import {readFileSync} from 'node:fs'
import * as auth from '../server/utils/db.js'

const password='example-test-password'
const legacy=pbkdf2Sync(password,'salt',210000,32,'sha256').toString('hex')
const origin='https://store.example'
function setup(t){
 const sql=new DatabaseSync(':memory:')
 t.after(()=>sql.close())
 sql.exec(readFileSync(new URL('../../backend/schema.sql',import.meta.url),'utf8'))
 sql.prepare("INSERT INTO users VALUES(1,'One','one@example.org',?,'salt','customer'),(2,'Two','two@example.org','unused','salt','customer')").run(legacy)
 const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),
  run:()=>({meta:sql.prepare(q).run(...args)})
 })})}
 const cookies={}
 const event={context:{cloudflare:{env:{DB:db}}},origin,body:{email:'one@example.org',password}}
 const globals={setCookie:(_,k,v)=>cookies[k]=v,createError:details=>Object.assign(new Error(),details)}
 for(const [k,v] of Object.entries(globals)){
  globalThis[k]=v
  t.after(()=>{delete globalThis[k]})
 }
 function handler(name,overrides={}){
  const scope={...auth,...globals,defineEventHandler:f=>f,setHeader:()=>{},readBody:e=>e.body,
   getRequestHeader:e=>e.origin,getRequestURL:()=>new URL(origin),getCookie:(_,k)=>cookies[k],
   deleteCookie:(_,k)=>delete cookies[k],...overrides}
  const src=readFileSync(new URL('../server/api/'+name+'.post.js',import.meta.url),'utf8')
   .replace(/^import .*$/gm,'').replace('export default','return')
  return Function(...Object.keys(scope),src)(...Object.values(scope))
 }
 return {handler,sql,event,cookies,user:()=>sql.prepare('SELECT * FROM users WHERE id=1').get()}
}

test('only a valid legacy login upgrades once and creates a usable session',async t=>{
 const {handler,event,user,cookies,sql}=setup(t)
 const login=handler('login')
 await assert.rejects(login({...event,body:{...event.body,password:'wrong'}}),{statusCode:401})
 assert.equal(user().password_hash,legacy)
 await login(event)
 const first=user()
 assert.match(first.password_hash,/^scrypt-v1:/)
 assert.notEqual(first.salt,'salt')
 assert.equal(sql.prepare('SELECT user_id FROM sessions WHERE token=?').get(cookies.medisession).user_id,1)
 await login(event)
 assert.deepEqual(user(),first)
})

test('reset during upgrade prevents stale login',async t=>{
 const {handler,event,user,cookies,sql}=setup(t)
 const login=handler('login',{passwordHash:async()=>{
  sql.exec("UPDATE users SET password_hash='reset' WHERE id=1")
  return 'stale'
 }})
 await assert.rejects(login(event),{statusCode:401})
 assert.equal(user().password_hash,'reset')
 assert.equal(cookies.medisession,undefined)
})

test('logout-all requires same origin and live session and preserves other accounts',async t=>{
 const {handler,event,cookies,sql}=setup(t)
 const logout=handler('logout-all')
 const token=c=>'a'.repeat(63)+c
 for(const c of 'abcd')sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token(c),c==='d'?2:1,c==='a'?'2000-01-01':'9999-12-31')
 cookies.medisession=token('a')
 await assert.rejects(logout(event),{statusCode:401})
 cookies.medisession=token('b')
 await assert.rejects(logout({...event,origin:'https://other.example'}),{statusCode:403})
 assert.equal(sql.prepare('SELECT count(*) n FROM sessions').get().n,4)
 assert.deepEqual(await logout(event),{ok:true})
 assert.equal(cookies.medisession,undefined)
 assert.deepEqual(sql.prepare('SELECT token FROM sessions').all().map(row=>row.token),[token('d')])
})
