
const assert=require('node:assert/strict'),vm=require('node:vm'),{DatabaseSync}=require('node:sqlite');
async function main(source,schema,vue) {
const sql=new DatabaseSync(':memory:');
sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT);INSERT INTO users VALUES(1,'Manager one','one@example.test'),(2,'Worker one','two@example.test'),(3,'Manager two','three@example.test'),(4,'Worker two','four@example.test');"+schema);
const db={prepare(q){const st=sql.prepare(q);const bound=(...params)=>({first:()=>st.get(...params)||null,all:()=>({results:st.all(...params)}),run:()=>({meta:{changes:Number(st.run(...params).changes)}})});return {...bound(),bind:bound}}};
let handler;const ctx={defineEventHandler:f=>{handler=f;return f},getMethod:e=>e.method,getRequestHeader:(e,k)=>e.headers?.[k],getRequestURL:()=>new URL('https://example.test/'),getRouterParam:e=>e.action,getQuery:e=>e.query||{},readBody:async e=>e.body,createError:({statusCode,message})=>Object.assign(new Error(message),{statusCode}),setHeader:()=>{},getDB:()=>db,currentUser:async e=>e.user?{id:e.user}:null,currentImedAdmin:async e=>!!e.owner,URL,Intl,Date,crypto:globalThis.crypto};
vm.runInNewContext(source.replace(/^import .*$/gm,'').replace('export default defineEventHandler','defineEventHandler'),ctx);
const req=(action,body,auth={},query)=>handler({action,method:body===undefined?'GET':'POST',body,query,headers:{origin:'https://example.test'},...auth});
const reject=(p,status)=>assert.rejects(p,e=>e.statusCode===status);
await reject(req('state'),401);
await req('request',{workshop:1,role:'manager'},{user:1});
assert.equal((await req('state',undefined,{user:1})).role,'pending');
await reject(req('approve',{user_id:1,workshop:1,role:'manager',status:'active'},{user:1}),403);
await req('approve',{user_id:1,workshop:1,role:'manager',status:'active'},{owner:true});
for(const [user,workshop,role] of [[2,1,'staff'],[3,2,'manager'],[4,2,'staff']]){await req('request',{workshop},{user});await req('approve',{user_id:user,workshop,role,status:'active'},{owner:true})}
const row={workshop:1,day:'2026-12-01',stage:'cut',heads:3,status:'normal',outputs:[{product:'A',qty:100},{product:'B',qty:50}],revision:0,note:''};
await reject(req('daily',row,{user:2}),403);
await reject(req('daily',{...row,workshop:2},{user:1}),403);
await reject(req('daily',row,{user:1,headers:{origin:'https://evil.test'}}),403);
await reject(req('daily',{...row,heads:0},{user:1}),400);
await req('daily',row,{user:1});
await reject(req('daily',row,{user:1}),409);
await req('daily',{...row,heads:4,revision:1},{user:1});
const manager=await req('state',undefined,{user:1},{workshop:2});
assert.equal(manager.workshop,1);assert.equal(manager.records[0].heads,4);assert.equal(manager.records[0].outputs.length,2);
assert.equal((await req('state',undefined,{user:3})).records.length,0);
const task={workshop:1,user_id:2,day:'2026-12-14',stage:'pack',product:'A',qty:50,note:'test'};
await reject(req('task',{...task,user_id:4},{user:1}),403);
await req('task',task,{user:1});
let worker=await req('state',undefined,{user:2});
assert.equal(worker.role,'staff');assert.equal(worker.tasks.length,1);assert.equal(worker.records,undefined);assert.equal(worker.members,undefined);
assert.equal((await req('state',undefined,{user:4})).tasks.length,0);
await req('approve',{user_id:1,workshop:1,role:'manager',status:'disabled'},{owner:true});
await reject(req('daily',{...row,revision:2},{user:1}),403);
assert.equal((await req('state',undefined,{owner:true},{workshop:1})).records.length,1);
new vm.Script(vue.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,''));
console.log('PASS: role isolation, pending signup, owner approval, group output edits, stale revision, CSRF, staff task isolation, disable, schema and page script syntax');
}

const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
main(...['frontend/server/api/saba-team/[action].js','frontend/saba-team-schema.sql','frontend/pages/saba-team.vue'].map(p=>fs.readFileSync(path.join(root,p),'utf8'))).catch(e=>{console.error(e);process.exitCode=1});
