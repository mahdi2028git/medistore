import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('production SSR renders lightweight gated shell, calendar loads client-side and lazy UI only after scope',()=>{
 const source=read('pages/production.vue'),{descriptor,errors}=parse(source);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'production.vue',id:'production-cpu'}).errors,[])
 assert.doesNotMatch(source,/await useRequestFetch/);assert.match(source,/defineAsyncComponent\(\(\)=>import/);assert.match(source,/onMounted\(loadPlanner\)/);assert.match(source,/plannerState==='checking'/);assert.match(source,/verified\?\.allowed\?\.includes\(verified.workshop\)/);assert.match(source,/if\(!access.value.manager\|\|!access.value.admin\)/)
 const guard=read('server/middleware/saba-survey.js');assert.match(guard,/await requireInternalProduction\(event\)/);assert.match(guard,/scopedWorkshop\(scope,getQuery\(event\).workshop\)/)
})
test('layout reuses already verified SSR scope, no internal navigation HTTP from SSR',()=>{
 const s=read('layouts/production.vue');assert.doesNotMatch(s,/await useAsyncData|await useRequestFetch/);assert.match(s,/event\?\.context\?\.internalProductionScope/);assert.match(s,/if\(legacyApp.value\|\|calendar.value\|\|scope.value.allowed.length\)return/);assert.match(s,/onMounted\(loadScope\)/)
})
test('read-only identity does not execute schema DDL, admin permission and legacy default retained',async()=>{
 const src=read('server/utils/planning-team.js').replace(/^import.*\n/gm,'').replace(/^export \{.*\n/gm,'').replace('export async function identity','return async function identity')
 let batches=0
 const db={prepare:()=>({bind:()=>({first:async()=>({state:'active'})})}),batch:async()=>{batches++}}
 const make=admin=>new Function('currentImedAdmin','currentUser','getDB','teamSchema','createError','setHeader','getRequestHeader','getRequestURL',src)(async()=>admin,async()=>({id:1}),()=>db,['CREATE TABLE'],x=>Object.assign(Error(x.message),x),()=>{},()=>'',()=>({origin:''}))
 assert.equal((await make(true)({},false,{ensureSchema:false})).status,'admin');assert.equal(batches,0)
 assert.equal((await make(false)({},false,{ensureSchema:false})).status,'active');assert.equal(batches,0)
 await make(false)({},false);assert.equal(batches,1)
 assert.match(read('server/utils/saba-internal-access.js'),/identity\(event,false,\{ensureSchema:false\}\)/)
})

test('denied UI passes sanitized original production route to independently compiled error shell',async()=>{
 const src=read('server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 const handler=new Function('defineEventHandler','getRequestURL','requireInternalProduction','createError',src)(f=>f,()=>({pathname:'/production/targets',search:'?workshop=1&month=1405%2F10&key=secret&next=https://evil.invalid'}),async()=>{throw Object.assign(Error('denied'),{statusCode:401})},x=>Object.assign(Error(x.statusMessage),x))
 await assert.rejects(handler({context:{}}),e=>e.statusCode===401&&e.data.productionReturn==='/production/targets?workshop=1&month=1405%2F10')
 assert.match(read('error.vue'),/props.error\?\.data\?\.productionReturn/)
})

test('HTML production denial is private and redirects anonymous browser to encoded owner return without production data',async()=>{
 const src=read('server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 let headers={}
 const make=(accept,status=401)=>new Function('defineEventHandler','getRequestURL','requireInternalProduction','createError','getRequestHeader','setHeader','sendRedirect',src)(f=>f,()=>({pathname:'/production/targets',search:'?workshop=1&month=1405%2F10&key=secret&next=https://evil.invalid'}),async()=>{throw Object.assign(Error('denied'),{statusCode:status})},x=>Object.assign(Error(x.statusMessage),x),()=>accept,(_e,k,v)=>{headers[k.toLowerCase()]=v},(_e,path,code)=>new Response(null,{status:code,headers:{...headers,Location:path}}))
 const response=await make('text/html,application/xhtml+xml')({context:{}})
 assert.equal(response.status,302);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.match(response.headers.get('location'),/production_return=%2Fproduction%2Ftargets%3Fworkshop%3D1%26month%3D1405%252F10/);assert.doesNotMatch(response.headers.get('location'),/secret|evil\.invalid/)
 const denied=await make('text/html',403)({context:{}}),html=await denied.text()
 assert.equal(denied.status,403);assert.equal(denied.headers.get('cache-control'),'private, no-store');assert.doesNotMatch(html,/secret|evil\.invalid|public-calendar|actualTotals/)
 await assert.rejects(make('application/json')({context:{}}),{statusCode:401})
})
