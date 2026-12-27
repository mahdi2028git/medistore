import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const routes=[["/dashboard/saba-product-targets","/production/targets"],["/dashboard/saba-hourly-capacity","/production/hourly-capacity"],["/dashboard/saba-set-capacity-report","/production/set-capacity"],["/dashboard/saba-production-settings","/production/settings"],["/dashboard/saba-production-cost","/production/cost"],["/dashboard/saba-paper-reports","/production/paper-reports"],["/dashboard/saba-source-evidence","/production/evidence"],["/dashboard/saba-management","/production/management"],["/dashboard/saba-capacity-report","/production/capacity-report"],["/dashboard/saba-capacity-survey","/production/capacity-survey"],["/dashboard/saba-production-review","/production/review"],["/dashboard/saba-customer-production-orders","/production/orders"],["/dashboard/saba-flow-review","/production/flow"],["/dashboard/saba-daily-report","/production/daily-report"],["/dashboard/saba-cut-formulas","/production/cut-formulas"],["/dashboard/saba-operator-report-review","/production/report-review"],["/dashboard/planning-legacy","/production/team-archive"],["/dashboard/planning","/production/team"],["/surveys","/production/reports"],["/workshop-daily-report","/production/workshop-report"]]
const pages=["pages/saba-cut-formulas.vue","pages/saba-capacity-survey.vue","pages/saba-production-settings.vue","pages/saba-management.vue","pages/saba-set-capacity-report.vue","pages/planning-workbench.vue","pages/saba-source-evidence.vue","pages/saba-customer-production-orders.vue","pages/saba-cutting-daily.vue","pages/saba-flow-review.vue","pages/saba-paper-reports.vue","pages/saba-production-review.vue","pages/saba-capacity-report.vue","pages/saba-product-targets.vue","pages/saba-production-cost.vue","pages/saba-hourly-capacity.vue","pages/saba-operator-report-review.vue","pages/workshop-daily-report.vue","pages/surveys.vue","pages/planning-private-archive.vue","pages/production.vue","pages/saba-standalone-calculator.vue"]
test('all production views use one shared tab layout and legacy bookmarks remain aliases',()=>{
 const all=pages.map(read).join('\n')
 for(const [oldPath,path] of routes){
  assert.ok(all.includes("path:'"+path+"'"),path)
  assert.ok(all.includes("'"+oldPath+"'"),oldPath)
 }
 for(const p of pages){const source=read(p);assert.match(source,/definePageMeta\(\{layout:'production'/,p);assert.doesNotMatch(source,/<SabaManagerNav/,p)}
 const source=read('layouts/production.vue'),{descriptor,errors}=parse(source);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'production.vue',id:'production-layout'}).errors,[])
 assert.match(source,/access:'1'/);assert.match(source,/<SabaManagerNav v-if="!legacyApp" :scope="scope" compact\/>/);assert.match(source,/<SabaManagerNav :scope="scope" compact mode="footer"\/>/)
 assert.match(read('app.vue'),/<NuxtLayout><NuxtPage \/><\/NuxtLayout>/)
 const store=read('pages/dashboard.vue');assert.doesNotMatch(store,/SabaManagerNav|SabaCapacityOverview|sabaManagerGroups/);assert.equal((store.match(/href="\/production"/g)||[]).length,1)
})
test('navigation scope-only API returns before reading any private receipt snapshot',async()=>{
 const src=read('server/api/planning/saba-internal-calendar.get.js').replace(/^import .*$/gm,'').replace('export default','return')
 let queried=false
 const handler=new Function('defineEventHandler','requireInternalProduction','scopedWorkshop','getQuery','createError','scopedCalendar','publicCalendarSnapshot',src)(x=>x,async()=>({manager:false,admin:false,allowed:['1']}),(s,w)=>w===undefined?'1':s.allowed.includes(w)?w:null,e=>e.query,e=>Object.assign(Error(),e),()=>{queried=true;throw Error('snapshot')},{})
 assert.deepEqual(await handler({query:{access:'1'}}),{manager:false,admin:false,allowed:['1'],workshop:'1'});assert.equal(queried,false)
 await assert.rejects(handler({query:{access:'1',workshop:'2'}}),{statusCode:403})
})
