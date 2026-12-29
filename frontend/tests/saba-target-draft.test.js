import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {compile} from '@vue/compiler-dom'
import * as Vue from 'vue'
import {renderToString} from 'vue/server-renderer'
import {initialTargetDraft,targetDraftPayload,targetEditText} from '../shared/saba-target-draft.mjs'
import {manualTargetCatalog,normalizeManualTargets} from '../shared/saba-product-targets.mjs'
import {saveManualProductionTargets,readManualProductionTargets} from '../server/utils/saba-product-targets.js'
import {internalProductionScope} from '../shared/saba-internal-access.mjs'
const goods=[
 {code:'4010001',name:'ست گان بیمار',group:'ست گان ها',kind:'محصول تولیدی',shop:1,active:true,unit:'عدد',basis:'ست'},
 {code:'3010002',name:'گان بیمار ساده',group:'گان ها',kind:'محصول تولیدی',shop:1,active:true,unit:'عدد',basis:'عدد'},
 {code:'4020001',name:'ست ملحفه ساده و روبالشتی',group:'ست ملحفه ها',kind:'محصول تولیدی',shop:1,active:true,unit:'عدد',basis:'ست'},
 {code:'2040001',name:'برش گان',group:'برش',kind:'برش و اقلام میانی',shop:null,active:true,unit:'عدد',basis:null},
 {code:'3010100',name:'کالای غیرفعال',group:'گان ها',kind:'غیرفعال',shop:null,active:false,unit:'عدد',basis:null}]
const catalog=manualTargetCatalog(goods,'1').map(g=>({...g,capacity:g.eligible?{suggested:g.code==='4010001'?22000:100,minimum:100,maximum:22000}:null,confirmedDemand:0}))
const prior=[{code:'3010002',name:goods[1].name,unit:'عدد',quantity:24}]
function fixture(){const sql=new DatabaseSync(':memory:');const db={prepare(q){const stmt=sql.prepare(q);const wrap=(v=[])=>({bind(...v){return wrap(v)},first:async()=>stmt.get(...v)||null,run:async()=>({meta:stmt.run(...v)})});return wrap()}};return {sql,db}}
test('active planning manager can edit exact eligible suggested goal without saving untapped suggestions or altering stored goals',async()=>{
 const manager=internalProductionScope({user:{id:123},status:'active',admin:false},'planning_manager','office')
 assert.equal(manager.manager,true)
 let draft=initialTargetDraft(catalog,prior)
 assert.equal(draft['4010001'],'22000');assert.equal(draft['3010002'],'24');assert.equal(draft['4020001'],'100')
 assert.equal(draft['2040001'],undefined);assert.equal(draft['3010100'],undefined)
 assert.deepEqual(targetDraftPayload(catalog,prior,draft,{}).rows,[{code:'3010002',unit:'عدد',quantity:24}])
 draft['4010001']='۱۲٬۳۴۵'
 const changes=targetDraftPayload(catalog,prior,draft,{'4010001':true})
 assert.deepEqual(changes.errors,{})
 assert.deepEqual(changes.rows,[{code:'3010002',unit:'عدد',quantity:24},{code:'4010001',unit:'ست',quantity:12345}])
 const {db}=fixture()
 const initial=await saveManualProductionTargets(db,'1','1405/10',0,normalizeManualTargets(prior,goods,'1405/10','1'))
 assert.equal(initial.revision,1)
 const saved=await saveManualProductionTargets(db,'1','1405/10',1,normalizeManualTargets(changes.rows,goods,'1405/10','1'))
 assert.equal(saved.revision,2);assert.equal(saved.rows.find(r=>r.code==='4010001').quantity,12345)
 assert.equal((await readManualProductionTargets(db,'1','1405/10')).rows.length,2)
})
test('empty touched removes only that saved target, zero is explicit, invalid or ineligible blocked, past suggested empty',()=>{
 const draft=initialTargetDraft(catalog,prior)
 draft['3010002']='';draft['4010001']='۰'
 const result=targetDraftPayload(catalog,prior,draft,{'3010002':true,'4010001':true})
 assert.deepEqual(result.rows,[{code:'4010001',unit:'ست',quantity:0}])
 for(const wrong of ['1.5','-1','1,2','1000001','abc']){
  draft['4010001']=wrong
  assert.ok(targetDraftPayload(catalog,prior,draft,{'4010001':true}).errors['4010001'])
 }
 assert.equal(targetEditText('۱٬۲۳۴'),'1234')
 assert.ok(targetDraftPayload(catalog,prior,draft,{'2040001':true}).errors['2040001'])
 assert.equal(initialTargetDraft(catalog,prior,{past:true})['4010001'],'')
 const inactive=[...prior,{code:'3010100',name:'غیرفعال',unit:'عدد',quantity:5}]
 assert.ok(targetDraftPayload(catalog,inactive,draft,{}).errors['3010100'])
})
test('conflict reload retains explicitly touched values and merges latest other manual goals; stale revision rejected',async()=>{
 const {db}=fixture()
 await saveManualProductionTargets(db,'1','1405/10',0,normalizeManualTargets(prior,goods,'1405/10','1'))
 const draft=initialTargetDraft(catalog,prior);draft['4010001']='12345'
 const touched={'4010001':true}
 const newer=[{...prior[0],quantity:48},{code:'4020001',name:goods[2].name,unit:'ست',quantity:7}]
 await saveManualProductionTargets(db,'1','1405/10',1,normalizeManualTargets(newer,goods,'1405/10','1'))
 assert.equal(await saveManualProductionTargets(db,'1','1405/10',1,normalizeManualTargets(targetDraftPayload(catalog,prior,draft,touched).rows,goods,'1405/10','1')),null)
 const latest=await readManualProductionTargets(db,'1','1405/10')
 const refreshed=initialTargetDraft(catalog,latest.rows,{prior:draft,touched})
 assert.equal(refreshed['4010001'],'12345');assert.equal(refreshed['3010002'],'48');assert.equal(refreshed['4020001'],'7')
 const result=targetDraftPayload(catalog,latest.rows,refreshed,touched)
 assert.deepEqual(result.rows.map(r=>[r.code,r.quantity]),[['3010002',48],['4010001',12345],['4020001',7]])
})
test('actual target template renders the editable goal immediately after product for manager, before capacity columns; past lock intact',async()=>{
 const raw=readFileSync(new URL('../pages/saba-product-targets.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(raw)
 assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'targets.vue',id:'targets'}).errors,[])
 assert.match(raw,/@input="changed\(g.code\)"/);assert.match(raw,/grid-column:1\/-1/);assert.match(raw,/\.save-bar\{position:sticky/);assert.match(raw,/load\(\{preserve:true\}\)/)
 const compiled=compile(descriptor.template.content,{mode:'function'})
 const render=new Function('Vue',compiled.code)(Vue)
 const g=catalog[0],draft=initialTargetDraft(catalog,prior),payload=targetDraftPayload(catalog,prior,draft,{})
 const component={render,setup(){return {navScope:null,initialDay:'1405/10/06',accessState:'ready',shop:'all',visibleShops:['1','2'],visibleCatalog:catalog,month:'1405/10',proformaBusy:false,excelBusy:false,excelPreview:null,excelPaste:'',readTargetFile:()=>{},readTargetPaste:()=>{},applyTargetFile:()=>{},state:{catalog,rows:prior,byShop:{'1':{revision:1,dailyCapacity:null},'2':{revision:0,dailyCapacity:null}}},filtered:catalog,shown:[g],targetCount:1,payload,edits:false,busy:false,dailyBusy:false,hasErrors:false,conflict:false,canSave:false,isPast:false,search:'',filter:'all',category:'',categories:[],dailyError:'',message:'',page:1,pageCount:1,draft,touched:{},fa:n=>String(n),dailyFor:()=>null,meanText:()=> '1163',shownGoal:()=>null,risk:()=>false,changed:()=>{},save:()=>{},changeScope:()=>{},changeWorkshop:()=>{},clearTarget:()=>{},retryDaily:()=>{},reloadConflict:()=>{},discardEdits:()=>{},changeToCurrent:()=>{},load:()=>{}}}}
 const app=Vue.createSSRApp(component);app.component('NuxtLink',{template:'<span><slot /></span>'});app.component('SabaProformaTargets',{template:'<div />'});app.component('SabaDailyUrgentTargets',{props:['initialDay'],template:'<div :data-day="initialDay" />'});app.component('SabaWorkshopDailyCapacity',{template:'<div />'});app.component('SabaManagerNav',{template:'<nav />'})
 const html=await renderToString(app)
 assert.ok(html.indexOf('هدف ماه (ست)')<html.indexOf('میانگین روزانه',html.indexOf('<tbody')))
 assert.match(html,/value="22000"[^>]*aria-label="هدف ست گان بیمار"|aria-label="هدف ست گان بیمار"[^>]*value="22000"/)
 const input=html.match(/<input[^>]*aria-label="هدف ست گان بیمار"[^>]*>/)?.[0]
 assert.ok(input&&!input.includes('disabled'))
 assert.match(html,/data-day="1405\/10\/06"/);assert.match(html,/پیشنهاد: 22000/);assert.match(html,/ذخیره تغییرات هدف/);assert.match(html,/ورود هدف از اکسل/);assert.match(html,/همه کارگاه‌ها/);assert.match(html,/همه کالاهای تولیدی/)
})
