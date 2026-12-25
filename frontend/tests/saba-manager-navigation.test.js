import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {sabaManagerGroups,sabaQuickLinks} from '../shared/saba-manager-navigation.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
test('manager tree is role-aware, short and scoped to genuine panel destinations',()=>{
 assert.deepEqual(sabaManagerGroups(null),[])
 assert.deepEqual(sabaManagerGroups({manager:false,admin:false}),[])
 const manager=sabaManagerGroups({manager:true,admin:false}).flatMap(g=>g.items)
 const admin=sabaManagerGroups({manager:true,admin:true}).flatMap(g=>g.items)
 for(const list of [manager,admin]){
  assert.equal(new Set(list.map(x=>x.href)).size,list.length)
  for(const path of ['/production?workshop=1','/production?workshop=2','/dashboard/saba-product-targets','/dashboard/saba-hourly-capacity','/dashboard/saba-production-cost','/dashboard/saba-production-settings','/surveys','/dashboard/planning'])assert.ok(list.some(x=>x.href===path),path)
  assert.ok(list.every(x=>x.text.length<30))
 }
 assert.ok(admin.some(x=>x.href==='/dashboard/saba-customer-production-orders'))
 assert.ok(!manager.some(x=>x.href==='/dashboard/saba-customer-production-orders'||x.href==='/dashboard'))
 assert.ok(manager.some(x=>x.href==='/dashboard/saba-flow-review')&&!admin.some(x=>x.href==='/dashboard/saba-flow-review'))
 assert.equal(sabaQuickLinks[0].href,'/dashboard/saba-management')
})
test('navigation compiles and only renders after a manager scope is verified',()=>{
 const source=read('../components/SabaManagerNav.vue'),{descriptor,errors}=parse(source)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaManagerNav.vue',id:'saba-navigation'}).errors,[])
 assert.match(source,/v-if="groups.length"/);assert.match(source,/aria-current=/);assert.match(source,/<details class="nav-map"/)
 assert.match(read('../server/api/planning/saba-dashboard-summary.get.js'),/await requireSabaPlanningManager\(event\)/)
 assert.match(read('../composables/useSabaManagerNavigationScope.js'),/result\?\.manager===true/)
 assert.match(read('../pages/dashboard.vue'),/SabaManagerNav v-if="!demoMode"/)
 assert.match(read('../pages/planning-workbench.vue'),/SabaManagerNav v-if="active&&dashboardManager"/)
 assert.match(read('../pages/production.vue'),/SabaManagerNav v-if="access.manager"/)
})

test('manager dashboard protected before SSR: manager and legacy admin pass; ordinary role denied',async()=>{
 const source=read('../server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 const make=new Function('defineEventHandler','getRequestURL','requireInternalProduction','createError',source)
 const event={}
 const createError=info=>Object.assign(new Error(info.statusMessage),info)
 for(const scope of [{manager:true,admin:false},{manager:true,admin:true},{manager:false,admin:false}]){
  const handler=make(f=>f,()=>({pathname:'/dashboard/saba-management'}),async()=>scope,createError)
  if(scope.manager)await assert.doesNotReject(()=>handler(event))
  else await assert.rejects(()=>handler(event),e=>e.statusCode===403)
 }
})
