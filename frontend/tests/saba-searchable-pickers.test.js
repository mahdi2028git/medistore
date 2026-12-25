import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {computed,ref,watch,nextTick,reactive} from 'vue'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const pages=['components/SabaDay.vue','components/SabaMonthly.vue','components/SabaOrderPlan.vue','pages/production-order.vue','pages/saba-cutting-daily.vue','pages/saba-hourly-capacity.vue','pages/saba-production-cost.vue','pages/saba-capacity-report.vue']
test('each paired product selector compiles with shared combobox while retaining scoped actions',()=>{
 for(const page of pages){
  const source=read(page),{descriptor,errors}=parse(source)
  assert.deepEqual(errors,[],page)
  assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:page,id:'combo'}).errors,[],page)
  assert.match(source,/<SabaSearchCombobox/,page)
 }
 assert.match(read('components/SabaMonthly.vue'),/props.catalog.filter\(g=>String\(g.shop\)===shop.value\)/)
 assert.match(read('components/SabaOrderPlan.vue'),/finalPlannerGoods\(props.catalog,props.shop\)/)
 assert.match(read('pages/saba-cutting-daily.vue'),/stationProductAllowed\(selected.value,g.code,g.group,isPacking.value\)/)
 assert.match(read('pages/saba-hourly-capacity.vue'),/if\(busy.value\|\|!selectedGood.value/)
 assert.match(read('pages/production-order.vue'),/:disabled="locked"/)
 assert.match(read('pages/production-order.vue'),/checkSimilar/)
 assert.match(read('pages/saba-capacity-report.vue'),/allow-custom required :maxlength="100"/)
 assert.doesNotMatch(read('pages/saba-capacity-report.vue'),/گزارش‌های ثبت‌شده<select/)
})
test('actual combobox handlers keep chosen product during a search, disable locked fields, never auto-select',()=>{
 const {descriptor,errors}=parse(read('components/SabaSearchCombobox.vue'));assert.deepEqual(errors,[])
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'SabaSearchCombobox.vue',id:'combo'}).errors,[])
 const code=descriptor.scriptSetup.content.replace(/^import.*\n/gm,'')+'\nreturn {typed,pick,key,close,display}'
 const make=new Function('computed','ref','watch','nextTick','defineProps','defineEmits',code)
 const props=reactive({id:'c',query:'',selectedName:'گان',selectedCode:'4010001',options:[{code:'4010002',name:'شان'}],preserveSelectionOnQuery:true,disabled:false,allowCustom:false})
 const events=[]
 const x=make(computed,ref,watch,nextTick,()=>props,()=> (...args)=>events.push(args))
 x.typed({target:{value:'شان'}});assert.deepEqual(events,[['query','شان']])
 assert.equal(props.selectedCode,'4010001')
 x.close();assert.equal(x.display.value,'گان')
 events.length=0;props.disabled=true;x.typed({target:{value:'a'}});x.pick(props.options[0]);assert.deepEqual(events,[])
 props.disabled=false;x.typed({target:{value:'شان'}});let prevented=false;x.key({key:'Enter',preventDefault:()=>{prevented=true}})
 assert.equal(prevented,true);assert.ok(!events.some(e=>e[0]==='select'))
 x.pick(props.options[0]);assert.deepEqual(events.at(-1),['select',props.options[0]])
})
test('legacy catalog quick choice uses the same search input and preserves open draft on filtering',()=>{
 const source=read('public/saba-planner-goods.mjs')
 assert.match(source,/id="q" type="search" role="combobox"/)
 assert.match(source,/id="q-list" role="listbox"/)
 assert.doesNotMatch(source,/id="pick"<|<select id="pick"/)
 assert.match(source,/const options=found.filter\(x=>x.shop\)/)
 assert.match(source,/function reset\(\)\{page=0;render\(\)\}/)
 assert.match(source,/با تغییر مدل، پیش‌نویس برش/)
 assert.match(source,/if\(pickerActive>=0\)choosePicker\(pickerRows\[pickerActive\]\)/)
 assert.doesNotThrow(()=>new Function(source.replace(/^import.*\n/gm,'')))
})
