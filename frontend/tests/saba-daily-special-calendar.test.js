import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from 'vue/compiler-sfc'
import {plannerCatalog} from '../server/saba/planner-catalog.mjs'
import {dailySpecialCatalog,normalizeUrgentTargets,partitionDailySpecialTargets,specialMonthTotals,urgentDaySummary,urgentPriorityDate} from '../shared/saba-urgent-target.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import {manualTargetCatalog} from '../shared/saba-product-targets.mjs'
import {readUrgentMonthState,readUrgentMonth} from '../server/utils/saba-urgent-targets.js'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),day='1405/10/06',month='1405/10'
const raw=[
 {code:'3020014',name:'شلوار بیمار (MRI) آبی نفتی 25 گرم',group_name:'شلوارها',active:1,saleable:1,unit:'عدد'},
 {code:'4010027',name:'ست گان کلاه شلوار M R I آبی نفتی 25 گرم',group_name:'ست گان ها',active:1,saleable:1,unit:'عدد'},
 {code:'4010003',name:'ست گان کلاه شلوار (MRI) 38 گرم',group_name:'ست گان ها',active:1,saleable:1,unit:'عدد'},
 {code:'2050010',name:'برش شلوار MRI',group_name:'پیش شلوار',active:1,saleable:1,unit:'عدد'},
 {code:'1010121',name:'پارچه اسپان',group_name:'پارچه',active:1,saleable:1,unit:'متر'},
 {code:'4200001',name:'کیف بیمار',group_name:'کیف بیمار',active:1,saleable:1,unit:'عدد'},
 {code:'4019999',name:'ست گان نمونه',group_name:'ست گان ها',active:0,saleable:1,unit:'عدد'}
],catalog=plannerCatalog(raw,[],[])
test('daily picker includes exact mapped active shop production beyond monthly goal; MRI component explicitly stage-only',()=>{
 const list=dailySpecialCatalog(catalog,'1'),mri=rankProducts(list,'ام‌آر‌آی')
 assert.deepEqual(mri.map(g=>g.code).sort(),['3020014','4010003','4010027'])
 assert.equal(mri.find(g=>g.code==='3020014').stage,'intermediate')
 assert.ok(manualTargetCatalog(catalog,'1').some(g=>g.code==='3020014'))
 assert.ok(!list.some(g=>['2050010','1010121','4200001','4019999'].includes(g.code)))
 assert.deepEqual(dailySpecialCatalog(catalog,'2').map(g=>g.code),['4200001'])
})
test('new special final SKU and intermediate are separate; no monthly target / demand / capacity double counting',()=>{
 const final={code:'4010027',unit:'ست',quantity:200,category:'custom',priority:'normal',covered:null},op={code:'3020014',unit:'عدد',quantity:250,category:'custom',priority:'normal',covered:null,stage:'intermediate'}
 const out=normalizeUrgentTargets([final,op],catalog,'1',day,day)
 assert.equal(out[0].stage,'intermediate');assert.equal(out[0].quantity,250)
 assert.equal(out[1].quantity,200)
 assert.deepEqual(specialMonthTotals(out).map(r=>[r.code,r.gross,r.net,r.unknown]),[['4010027',200,0,200]])
 assert.deepEqual(urgentDaySummary(out,[],[],day,false).map(r=>r.code),['4010027'])
 assert.equal(urgentPriorityDate({confirmed:true,urgent:true,code:op.code,unit:op.unit,dueDate:'1405/10/10'},[{...op,date:day,priority:'urgent'}],'1405/10/05'),'1405/10/10')
 assert.equal(partitionDailySpecialTargets(out,catalog,'1').valid.length,2)
 for(const bad of [{...op,category:'urgent'},{...op,covered:0},{...op,stage:undefined},{...final,code:'2050010'},{...final,code:'4200001'}])assert.throws(()=>normalizeUrgentTargets([bad],catalog,'1',day,day))
 assert.throws(()=>normalizeUrgentTargets([final,final],catalog,'1',day,day))
 assert.throws(()=>normalizeUrgentTargets([final],catalog,'1','1405/10/05',day))
 assert.throws(()=>normalizeUrgentTargets([final],catalog,'1',day,day,[day]))
 assert.deepEqual(normalizeUrgentTargets([],catalog,'1',day,day),[])
})
test('monthly read of existing special day rows retains per-day revision and scope',async()=>{
 const rows=[{date:day,revision:2,rows_json:JSON.stringify([{code:'3020014',unit:'عدد',quantity:250,category:'custom',stage:'intermediate'}])}]
 const db={prepare:sql=>({bind(...args){if(sql.startsWith('SELECT date'))assert.deepEqual(args,['1',month+'/01',month+'/31']);return {first:async()=>({name:'table'}),all:async()=>({results:rows})}}})}
 const s=await readUrgentMonthState(db,'1',month,2000)
 assert.equal(s.revisions[day],2);assert.equal(s.rows[0].date,day);assert.equal(s.rows[0].stage,'intermediate')
 assert.deepEqual(await readUrgentMonth(db,'1',month),s.rows)
})
test('board shows saved special goals and links to the separate target editor',()=>{
 const board=read('components/SabaTargetCalendarBoard.vue'),{descriptor,errors}=parse(board);assert.deepEqual(errors,[])
 const compiled=compileScript(descriptor,{id:'special-board'});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'board.vue',id:'special-board',compilerOptions:{bindingMetadata:compiled.bindings}}).errors,[])
 assert.doesNotMatch(board,/id="special-production-product"|saveSpecial\(|editSpecial\(|deleteSpecial\(|\/api\/planning\/saba-urgent-targets/)
 assert.doesNotMatch(board,/:to="targetPage"|ثبت و تغییر اهداف/);assert.match(board,/<header v-if="allocationMode" class="board-title">/)
 const targets=read('pages/saba-product-targets.vue'),editor=read('components/SabaDailyUrgentTargets.vue')
 assert.match(targets,/<SabaDailyUrgentTargets/);assert.match(targets,/:initial-day=/)
 assert.match(editor,/ذخیره هدف ویژه روز/);assert.match(editor,/props.initialDay/);assert.match(editor,/method:'PUT'/)
 const actual=read('components/SabaOrderPlan.vue');assert.doesNotMatch(actual,/<SabaDailyUrgentTargets/);assert.match(actual,/path:'\/production\/targets'/)
 assert.match(board,/const specialRows=d=>/);assert.match(board,/assignedRows:rows.value/);assert.doesNotMatch(board,/assignedRows:.*specialRows/)
 const api=read('server/api/planning/saba-urgent-targets.js')
 assert.match(api,/scope.manager===true&&scope.staffReadOnly!==true/);assert.match(api,/expectedRevision!==stored.revision/)
 assert.match(api,/saba_production_plan_settings WHERE month=\? AND workshop=\?/);assert.doesNotMatch(api,/UPDATE saba_manual_production_targets|INSERT INTO saba_manual_production_targets/)
})
