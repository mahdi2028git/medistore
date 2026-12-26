import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {sabaManagerGroups,sabaQuickLinks,sabaProductionMenus,sabaMenuCurrent} from '../shared/saba-manager-navigation.mjs'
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
 assert.match(read('../pages/production.vue'),/SabaManagerNav :scope="access" compact/)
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

test('production compact menus retain exactly manager destinations and no unauthorized controls',()=>{
 for(const scope of [{manager:true,admin:true},{manager:true,admin:false}]){
  const groups=sabaProductionMenus(scope);assert.deepEqual(groups.map(g=>g.title),['برنامه تولید','ثبت و گزارش','هدف و ظرفیت','ابزارها'])
  const expected=[...sabaManagerGroups(scope).flatMap(g=>g.items.map(x=>x.href)),'/dashboard/saba-management','/workshop-daily-report?mode=calculator'].sort()
  assert.deepEqual(groups.flatMap(g=>g.items.map(x=>x.href)).sort(),expected)
 }
 assert.deepEqual(sabaProductionMenus(null),[]);assert.deepEqual(sabaProductionMenus({manager:false,allowed:[]}),[])
 for(const shop of ['1','2']){
  const groups=sabaProductionMenus({manager:false,allowed:[shop]})
  assert.deepEqual(groups.flatMap(g=>g.items.map(x=>x.href)),['/production?workshop='+shop,'/surveys','/workshop-daily-report?workshop='+shop,'/workshop-daily-report?mode=calculator&workshop='+shop])
  assert.ok(!groups.some(g=>g.title==='هدف و ظرفیت'))
 }
})
test('active route handles dashboard production alias, default scope and exact shop',()=>{
 const groups=sabaProductionMenus({manager:true}),scope={workshop:'1',allowed:['1','2']}
 assert.ok(sabaMenuCurrent('/production?workshop=1',{path:'/dashboard/production',query:{}},scope,groups))
 assert.ok(!sabaMenuCurrent('/production?workshop=2',{path:'/dashboard/production',query:{}},scope,groups))
 assert.ok(sabaMenuCurrent('/production?workshop=2',{path:'/production',query:{workshop:'2'}},scope,groups))
 assert.ok(!sabaMenuCurrent('/dashboard/saba-source-evidence',{path:'/dashboard/saba-source-evidence',query:{kind:'order-bom'}},scope,groups))
 assert.ok(sabaMenuCurrent('/dashboard/saba-source-evidence?kind=order-bom',{path:'/dashboard/saba-source-evidence',query:{kind:'order-bom'}},scope,groups))
 const lead=sabaProductionMenus({manager:false,allowed:['1']});assert.ok(!sabaMenuCurrent('/workshop-daily-report?workshop=1',{path:'/workshop-daily-report',query:{workshop:'1',mode:'calculator'}},{},lead))
 assert.ok(sabaMenuCurrent('/workshop-daily-report?mode=calculator&workshop=1',{path:'/workshop-daily-report',query:{workshop:'1',mode:'calculator'}},{},lead))
 assert.match(read('../pages/production.vue'),/mode="footer" compact/)
 assert.ok(read('../pages/production.vue').includes("alias:['/dashboard/production']"))
})
