import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {sabaManagerGroups,sabaQuickLinks,sabaProductionMenus,sabaProductionTools,sabaMenuCurrent} from '../shared/saba-manager-navigation.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
test('manager tree is role-aware, short and scoped to genuine panel destinations',()=>{
 assert.deepEqual(sabaManagerGroups(null),[])
 assert.deepEqual(sabaManagerGroups({manager:false,admin:false}),[])
 const manager=sabaManagerGroups({manager:true,admin:false}).flatMap(g=>g.items)
 const admin=sabaManagerGroups({manager:true,admin:true}).flatMap(g=>g.items)
 for(const list of [manager,admin]){
  assert.equal(new Set(list.map(x=>x.href)).size,list.length)
  for(const path of ['/production?workshop=1','/production?workshop=2','/production/targets','/production/hourly-capacity','/production/cost','/production/settings','/production/reports'])assert.ok(list.some(x=>x.href===path),path)
  assert.ok(list.every(x=>x.text.length<30));assert.ok(!list.some(x=>x.href.includes('/production/team')))
 }
 assert.ok(admin.some(x=>x.href==='/production/orders'))
 assert.ok(!manager.some(x=>x.href==='/production/orders'||x.href==='/dashboard'))
 assert.ok(manager.some(x=>x.href==='/production/flow')&&!admin.some(x=>x.href==='/production/flow'))
 assert.equal(sabaQuickLinks[0].href,'/production/management')
})
test('navigation compiles and only renders after a manager scope is verified',()=>{
 const source=read('../components/SabaManagerNav.vue'),{descriptor,errors}=parse(source)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaManagerNav.vue',id:'saba-navigation'}).errors,[])
 assert.match(source,/v-if="groups.length"/);assert.match(source,/aria-current=/);assert.match(source,/<details class="nav-map"/)
 assert.match(read('../server/api/planning/saba-dashboard-summary.get.js'),/await requireSabaPlanningManager\(event\)/)
 assert.match(read('../composables/useSabaManagerNavigationScope.js'),/result\?\.manager===true/)
 assert.doesNotMatch(read('../pages/dashboard.vue'),/<SabaManagerNav|<SabaCapacityOverview/);assert.match(read('../pages/dashboard.vue'),/href="\/production"/)
 assert.match(read('../pages/planning-workbench.vue'),/layout:'production'/)
 assert.match(read('../pages/production.vue'),/layout:'production'/)
})

test('manager dashboard protected before SSR: manager and legacy admin pass; ordinary role denied',async()=>{
 const source=read('../server/middleware/saba-survey.js').replace(/^import.*\n/gm,'').replace('export default','return')
 const make=new Function('defineEventHandler','getRequestURL','requireInternalProduction','createError',source)
 const event={}
 const createError=info=>Object.assign(new Error(info.statusMessage),info)
 for(const scope of [{manager:true,admin:false},{manager:true,admin:true},{manager:false,admin:false}]){
  const handler=make(f=>f,()=>({pathname:'/production/management'}),async()=>scope,createError)
  if(scope.manager)await assert.doesNotReject(()=>handler(event))
  else await assert.rejects(()=>handler(event),e=>e.statusCode===403)
 }
})

test('production compact menus retain exactly manager destinations and no unauthorized controls',()=>{
 for(const scope of [{manager:true,admin:true},{manager:true,admin:false}]){
  const groups=sabaProductionMenus(scope);assert.deepEqual(groups.map(g=>g.title),['داشبورد','تقویم','گزارش‌ها','تعیین اهداف']);assert.deepEqual(groups.map(g=>g.href),['/production/management','/production?workshop=1','/production/reports','/production/targets'])
  const expected=[...sabaManagerGroups(scope).flatMap(g=>g.items.map(x=>x.href)),'/production/management','/production/workshop-report','/production/report-review','/production/workshop-report?mode=calculator'].sort()
  assert.deepEqual([...groups.flatMap(g=>g.items),...sabaProductionTools(scope)].map(x=>x.href).sort(),expected)
 }
 assert.deepEqual(sabaProductionMenus(null),[]);assert.deepEqual(sabaProductionMenus({manager:false,allowed:[]}),[])
 for(const shop of ['1','2']){
  const groups=sabaProductionMenus({manager:false,allowed:[shop]})
  assert.deepEqual([...groups.flatMap(g=>g.items),...sabaProductionTools({manager:false,allowed:[shop]})].map(x=>x.href),['/production?workshop='+shop,'/production/reports','/production/workshop-report?workshop='+shop,'/production/workshop-report?mode=calculator&workshop='+shop])
  assert.ok(!groups.some(g=>g.title==='تعیین اهداف'))
 }
})
test('active route handles dashboard production alias, default scope and exact shop',()=>{
 const groups=sabaProductionMenus({manager:true}),scope={workshop:'1',allowed:['1','2']}
 assert.ok(sabaMenuCurrent('/production?workshop=1',{path:'/dashboard/production',query:{}},scope,groups))
 assert.ok(!sabaMenuCurrent('/production?workshop=2',{path:'/dashboard/production',query:{}},scope,groups))
 assert.ok(sabaMenuCurrent('/production?workshop=2',{path:'/production',query:{workshop:'2'}},scope,groups))
 assert.ok(!sabaMenuCurrent('/production/evidence',{path:'/production/evidence',query:{kind:'order-bom'}},scope,groups))
 assert.ok(sabaMenuCurrent('/production/evidence?kind=order-bom',{path:'/production/evidence',query:{kind:'order-bom'}},scope,groups))
 const leadScope={manager:false,allowed:['1']},lead=[...sabaProductionMenus(leadScope),{items:sabaProductionTools(leadScope)}];assert.ok(!sabaMenuCurrent('/production/workshop-report?workshop=1',{path:'/production/workshop-report',query:{workshop:'1',mode:'calculator'}},{},lead))
 assert.ok(sabaMenuCurrent('/production/workshop-report?mode=calculator&workshop=1',{path:'/production/workshop-report',query:{workshop:'1',mode:'calculator'}},{},lead))
 assert.match(read('../layouts/production.vue'),/compact mode="footer"/)
 assert.ok(read('../pages/production.vue').includes("alias:['/dashboard/production']"))
})

test('gear is scoped, admin-only app download never exposed to workshop or planning manager',()=>{assert.ok(sabaProductionTools({manager:true,admin:true}).some(x=>x.href==='/api/admin/saba-workshop-apk'));assert.ok(!sabaProductionTools({manager:true,admin:false}).some(x=>x.href==='/api/admin/saba-workshop-apk'));assert.deepEqual(sabaProductionTools({allowed:[]}),[]);assert.match(read('../components/SabaManagerNav.vue'),/aria-label="ابزارها"/)})

test('production report menu has no separate paper review link',()=>{
 for(const scope of [{manager:true,admin:true},{manager:true,admin:false},{manager:false,allowed:['2']}]){
  const menu=sabaProductionMenus(scope)
  assert.ok(menu.some(g=>g.href==='/production/reports'))
  assert.ok(menu.flatMap(g=>g.items).every(x=>!x.href.includes('paper-reports')&&!x.text.includes('کاغذی')))
 }
})

test('manager calendar stays workshop-specific and report entry belongs to dashboard',()=>{const scope={manager:true,admin:true,allowed:['1','2'],workshop:'1'},groups=sabaProductionMenus(scope);assert.deepEqual(groups.map(g=>g.title),['داشبورد','تقویم','گزارش‌ها','تعیین اهداف']);assert.equal(groups[1].href,'/production?workshop=1');assert.ok(sabaMenuCurrent('/production?workshop=1',{path:'/production',query:{}},scope,groups));assert.ok(!groups[1].items.some(x=>x.href==='/production'));assert.ok(groups[0].items.some(x=>x.text==='ثبت تولید امروز'));assert.doesNotMatch(read('../pages/saba-management.vue'),/aria-label="دسترسی‌های تولید"/);assert.match(read('../layouts/production.vue'),/compact mode="footer"/);assert.doesNotMatch(read('../pages/production.vue'),/overview-actions/)})
