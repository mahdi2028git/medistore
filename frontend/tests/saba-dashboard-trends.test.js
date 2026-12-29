import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {approvedOutageContext,dashboardTrendSeries,alignTrendMonths} from '../shared/saba-dashboard-trends.mjs'
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('daily and monthly trends keep stages/units distinct, explicit zero and missing distinct, current month not an extreme',()=>{
 const rows=[
  {code:'A',stage:'cut',unit:'عدد',days:[{date:'1405/08/01',quantity:50},{date:'1405/09/01',quantity:80},{date:'1405/10/01',quantity:20},{date:'1405/10/02',quantity:0},{date:'1405/10/05',quantity:999}]},
  {code:'B',stage:'cut',unit:'عدد',days:[{date:'1405/10/01',quantity:10}]},
  {code:'C',stage:'cut',unit:'متر',days:[{date:'1405/10/01',quantity:70}]},
  {code:'D',stage:'set',unit:'ست',days:[{date:'1405/10/01',quantity:4}]},
  {code:'E',stage:'finished',unit:'عدد',days:[{date:'1405/10/01',quantity:5}]},
  {code:'F',stage:'intermediate',unit:'عدد',days:[{date:'1405/10/01',quantity:900}]}
 ]
 const result=dashboardTrendSeries(rows,new Map([['A','کالای الف'],['B','کالای ب']]),'1405/10','1405/10/03',[{date:'1405/10/01',minutes:20},{date:'1405/10/01',minutes:30}])
 assert.equal(result.length,5);assert.equal(result.find(r=>r.stage==='intermediate').daily[0].quantity,900)
 const cut=result.find(r=>r.stage==='cut'&&r.unit==='عدد')
 assert.deepEqual(cut.daily.map(d=>d.quantity),[30,0,null])
 assert.equal(cut.daily[0].productCount,2)
 assert.deepEqual(cut.daily[0].topProduct,{name:'کالای الف',quantity:20})
 assert.deepEqual(cut.daily[0].outage,{reports:2,maximumMinutes:30})
 assert.deepEqual(cut.dailyExtremes.high,{quantity:30,periods:['1405/10/01']})
 assert.deepEqual(cut.dailyExtremes.low,{quantity:0,periods:['1405/10/02']})
 assert.deepEqual(cut.monthlyExtremes.high,{quantity:80,periods:['1405/09']})
 assert.deepEqual(cut.monthlyExtremes.low,{quantity:50,periods:['1405/08']})
 assert.equal(cut.monthly.at(-1).inProgress,true)
 assert.equal(cut.monthly.at(-1).outagePositiveDays,1)
 assert.equal(result.find(r=>r.stage==='set').monthlyExtremes.high,null)
 const aligned=alignTrendMonths(cut.monthly,['1405/07','1405/08','1405/09','1405/10'],'1405/10/03')
 assert.equal(aligned[0].quantity,null);assert.equal(aligned[1].quantity,50)
})
test('outage context validates days and minutes, does not sum duplicated reports, zero can be reported',()=>{
 const m=approvedOutageContext([{date:'1405/10/01',minutes:0},{date:'1405/10/01',minutes:40},{date:'1405/10/02',minutes:0},{date:'1405/10/03',minutes:1441},{date:'1405/10/05',minutes:2},{date:'garbage',minutes:2}],'1405/10/03')
 assert.deepEqual([...m], [['1405/10/01',{reports:2,maximumMinutes:40}],['1405/10/02',{reports:1,maximumMinutes:0}]])
})
test('existing manager-only endpoint remains read only; interruption evidence requires matched approval audit',()=>{
 const api=source('server/api/planning/saba-dashboard-summary.get.js')
 assert.match(api,/await requireSabaPlanningManager\(event\)/);assert.match(api,/scope.allowed.map/)
 assert.match(api,/a.original_payload=i.payload/);assert.match(api,/i.status='approved' AND a.decision='approved'/)
 assert.doesNotMatch(api,/\.(run|exec)\(/)
 const parent=source('components/SabaCapacityOverview.vue')
 assert.ok(parent.indexOf('<SabaDashboardTrends')>parent.indexOf('آمار کلی تمام دوره‌های ثبت‌شده'))
})
test('trend component compiles and uses separate workshop scope, responsive accessible controls, explicit uncertainty',async()=>{
 const {parse,compileScript,compileTemplate}=await import('@vue/compiler-sfc'),filename='SabaDashboardTrends.vue',c=source('components/'+filename)
 const {descriptor,errors}=parse(c,{filename});assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'saba-trend'})
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename,id:'saba-trend',compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
 assert.match(c,/shop=ref\('all'\)/);assert.match(c,/v-model="period"/);assert.match(c,/دلیل قطعی اوج یا کف/)
 assert.match(c,/فاقد ثبت به معنی تولید صفر نیست/);assert.match(c,/@media\(max-width:480px\)/)
})

test('monthly trend includes actual highest-volume model by accumulated quantity',()=>{const rows=[{code:'a',stage:'finished',unit:'عدد',days:[{date:'1405/10/01',quantity:8},{date:'1405/10/02',quantity:8}]},{code:'b',stage:'finished',unit:'عدد',days:[{date:'1405/10/01',quantity:10}]}];const m=dashboardTrendSeries(rows,new Map([['a','گان'],['b','شان']]),'1405/10','1405/10/03')[0].monthly[0];assert.deepEqual(m.topProduct,{name:'گان',quantity:16});assert.equal(m.productCount,2)})
