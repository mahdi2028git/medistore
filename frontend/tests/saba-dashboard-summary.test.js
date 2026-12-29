import test from 'node:test'
import assert from 'node:assert/strict'
import {capacityDashboardRows,dashboardReceiptStage,recordedDashboardStages,recordedDashboardProducts} from '../shared/saba-dashboard-summary.mjs'
import {readFileSync} from 'node:fs'
test('dashboard preserves units, historical half means, and matched actuals without inferred zeros',()=>{
 const rows=capacityDashboardRows([{code:'1',unit:'ست',stage:'set',days:[{date:'1405/08/01',quantity:100},{date:'1405/09/01',quantity:200},{date:'1405/10/01',quantity:30}]},{code:'2',unit:'ست',stage:'set',days:[{date:'1405/10/01',quantity:20}]},{code:'3',unit:'عدد',stage:'intermediate',days:[{date:'1405/10/01',quantity:999}]}],[{code:'1',unit:'ست',quantity:500}], '1405/10')
 assert.deepEqual(rows[0],{unit:'ست',actual:50,actualDays:1,matchedActual:30,target:500,targetProducts:1,historyDays:2,minimum:100,maximum:200})
 assert.equal(rows[1].actual,null);assert.equal(rows[1].target,null)
})
test('dashboard API is read-only and independently manager guarded',()=>{
 const source=readFileSync(new URL('../server/api/planning/saba-dashboard-summary.get.js',import.meta.url),'utf8')
 assert.match(source,/await requireSabaPlanningManager\(event\)/)
 assert.doesNotMatch(source,/\.(run|exec)\(/)
 const page=readFileSync(new URL('../pages/saba-management.vue',import.meta.url),'utf8')
 assert.match(page,/await \$fetch\('\/api\/planning\/saba-dashboard-summary',\{query:\{access:'1'\}/)
 assert.match(page,/onMounted\(loadScope\)/)
 assert.doesNotMatch(page,/await useRequestFetch\(/)
 assert.match(page,/SabaCapacityOverview v-else-if="navScope"/)
 const guard=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 assert.match(guard,/'\/production\/management'\].includes\(path\)/)
})

test('dashboard cuts, finished sets and finished units stay separate, including verified W1 final units',()=>{
 assert.equal(dashboardReceiptStage('1','1005',1,'عدد'),'finished')
 assert.equal(dashboardReceiptStage('1','1005',0,'عدد'),'intermediate')
 const ranges=[{code:'1',unit:'عدد',stage:'cut',days:[{date:'1405/09/20',quantity:100},{date:'1405/10/01',quantity:10}]},{code:'2',unit:'قطعه',stage:'cut',days:[{date:'1405/10/01',quantity:5}]},{code:'3',unit:'ست',stage:'set',days:[{date:'1405/10/01',quantity:4}]},{code:'4',unit:'عدد',stage:'finished',days:[{date:'1405/10/01',quantity:7},{date:'1405/10/02',quantity:0}]},{code:'5',unit:'عدد',stage:'intermediate',days:[{date:'1405/10/01',quantity:99}]}]
 const rows=recordedDashboardStages(ranges,'1405/10')
 assert.equal(rows.length,4)
 assert.equal(rows.find(r=>r.stage==='cut'&&r.unit==='عدد').total,10)
 assert.equal(rows.find(r=>r.stage==='cut'&&r.unit==='قطعه').total,5)
 assert.equal(rows.find(r=>r.stage==='finished').total,7)
 assert.equal(rows.find(r=>r.stage==='finished').recordedDays,2)
 assert.equal(recordedDashboardStages(ranges).find(r=>r.stage==='cut'&&r.unit==='عدد').total,110)
 assert.equal(capacityDashboardRows([],[],'1405/10',ranges)[1].actual,7)
})
test('dashboard exposes explicit scoped stage data and keeps raw receipt counts distinct from observed capacity',()=>{
 const api=readFileSync(new URL('../server/api/planning/saba-dashboard-summary.get.js',import.meta.url),'utf8')
 assert.match(api,/scope.allowed.map/)
 assert.match(api,/includeClosedDays:true/)
 assert.match(api,/recordedDashboardStages\(recorded.ranges,month\)/)
 assert.doesNotMatch(api,/AND final_equivalent=1/)
 const component=readFileSync(new URL('../components/SabaCapacityOverview.vue',import.meta.url),'utf8')
 assert.match(component,/آمار کلی/)
 assert.match(component,/v-model="month"/)
 assert.match(component,/روز بدون رسید به معنی تولید صفر نیست/)
 assert.match(component,/روند روزانه/)
})

test('actual recorded holiday stays visible while planning observations exclude it',async()=>{
 const {observedDailyCapacity}=await import('../server/utils/saba-observed-daily-capacity.js')
 const receipt={event_id:'holiday-sample',workshop:'1',receipt_date:'1405/10/02',source_as_of:'1405/10/05',product_code:'3010002',center_code:'1005',final_equivalent:1,source_unit:'عدد',display_unit:'عدد',receipt_quantity:12}
 const normal=observedDailyCapacity([receipt],['1405/10'],'1',{classifyStage:dashboardReceiptStage})
 assert.equal(normal.ranges.length,0)
 const actual=observedDailyCapacity([receipt],['1405/10'],'1',{classifyStage:dashboardReceiptStage,includeClosedDays:true})
 assert.equal(recordedDashboardStages(actual.ranges,'1405/10')[0].total,12)
})

test('graph component compiles with Vue and has a responsive chart layout',async()=>{
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc')
 const filename='SabaCapacityOverview.vue',source=readFileSync(new URL('../components/'+filename,import.meta.url),'utf8')
 const {descriptor,errors}=parse(source,{filename})
 assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'saba-dashboard-chart'})
 const result=compileTemplate({source:descriptor.template.content,filename,id:'saba-dashboard-chart',compilerOptions:{bindingMetadata:script.bindings}})
 assert.deepEqual(result.errors,[])
 assert.match(source,/@media\(max-width:850px\)/)
})

test('named product bars are from the selected month only and preserve product and unit identities',()=>{
 const ranges=[{code:'1',unit:'عدد',stage:'cut',days:[{date:'1405/09/20',quantity:100},{date:'1405/10/01',quantity:20}]},{code:'1',unit:'ست',stage:'set',days:[{date:'1405/10/02',quantity:4}]},{code:'2',unit:'عدد',stage:'finished',days:[{date:'1405/09/20',quantity:9}]},{code:'3',unit:'عدد',stage:'finished',days:[{date:'1405/10/02',quantity:0}]}]
 const rows=recordedDashboardProducts(ranges,new Map([['1','کالا الف']]),'1405/10')
 assert.equal(rows.length,3);assert.equal(rows.find(r=>r.stage==='cut').total,20);assert.equal(rows.find(r=>r.stage==='set').total,4);assert.equal(rows.find(r=>r.code==='1').name,'کالا الف');assert.equal(rows.find(r=>r.code==='3').total,0)
 const c=readFileSync(new URL('../components/SabaCapacityOverview.vue',import.meta.url),'utf8')
 assert.ok(c.includes('v-for="stage in monthFamilyStages"'));assert.ok(c.indexOf('v-for="stage in monthFamilyStages"')<c.indexOf('id="product-graph-title"'));assert.ok(c.includes('familyLabel(r)'))
 assert.ok(c.indexOf('id="product-graph-title"')<c.indexOf('آمار کلی تمام دوره‌های ثبت‌شده'))
})
