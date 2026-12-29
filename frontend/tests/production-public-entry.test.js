import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileScript,compileTemplate} from 'vue/compiler-sfc'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const source=read('pages/production.vue'),script=source.slice(source.indexOf('let loadEpoch=0'),source.indexOf('onMounted(loadPlanner)')),ref=value=>({value})
function state(response,initial='checking'){
 const vars={plannerState:ref(initial),access:ref(null),publicEntry:ref(initial==='public'),workshop:ref(''),scope:ref({manager:false,admin:false,allowed:[]}),plannerGoods:ref([]),view:ref('daily'),route:{query:{}},$fetch:null}
 const calls=[];vars.$fetch=async (path,options)=>{calls.push(path);return response(path,options)}
 const load=Function(...Object.keys(vars),script+';return loadPlanner')(...Object.values(vars))
 return {vars,calls,load}
}
test('anonymous/ordinary customer sees public report calendars; no private data or goods lookup',async()=>{
 for(const statusCode of [401,403]){
  const x=state(async()=>{throw Object.assign(Error('denied'),{statusCode})})
  await x.load();assert.equal(x.vars.plannerState.value,'public');assert.equal(x.vars.access.value,null)
  assert.deepEqual(x.vars.scope.value,{manager:false,admin:false,allowed:[]})
  assert.deepEqual(x.calls,['/api/planning/saba-internal-calendar'])
 }
})
test('authorized manager and workshop still receive only server-verified private scope',async()=>{
 const snapshot={rows:[],months:[]}
 const x=state(async path=>path.endsWith('saba-internal-calendar')?{snapshot,workshop:'1',allowed:['1','2'],manager:true,admin:true}:{rows:[{shop:1,code:'synthetic'}]},'public')
 await x.load();assert.equal(x.vars.plannerState.value,'ready');assert.equal(x.vars.publicEntry.value,false);assert.deepEqual(x.vars.scope.value.allowed,['1','2'])
 assert.deepEqual(x.calls,['/api/planning/saba-internal-calendar','/api/planning/saba-internal-calendar','/api/admin/saba-planner-goods'])
 const y=state(async()=>({snapshot,workshop:'1',allowed:['1'],manager:false,admin:false}));await y.load();assert.equal(y.vars.plannerState.value,'scoped');assert.deepEqual(y.vars.scope.value.allowed,['1']);assert.equal(y.calls.length,2)
})
test('hub and direct report route share only the public reporting component; private planning is separate',()=>{
 for(const path of ['pages/production.vue','pages/saba-public-report-entry.vue','components/SabaPublicReportCalendars.vue']){
  const {descriptor,errors}=parse(read(path));assert.deepEqual(errors,[]);const compiled=compileScript(descriptor,{id:path})
  assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:path,id:path,compilerOptions:{bindingMetadata:compiled.bindings}}).errors,[])
 }
 assert.match(source,/<SabaPublicReportCalendars v-if="plannerState==='public'" show-panel-link/)
 assert.match(source,/<SabaMonthly v-else/)
 const c=read('components/SabaPublicReportCalendars.vue')
 assert.match(c,/href="\/panel-login\?production_return=%2Fproduction"/)
 assert.doesNotMatch(c,/saba-internal-calendar|saba-product-targets|saba-report-history|saba-planner-goods/)
})

test('manager calendar shell is ready while snapshot and product catalog are still fetching',async()=>{let finish,enteredGoods;const pending=new Promise(resolve=>{finish=resolve}),goodsStarted=new Promise(resolve=>{enteredGoods=resolve});const x=state(async(path,options)=>{if(options.query?.access==='1')return {workshop:'1',allowed:['1','2'],manager:true,admin:true};if(path.includes('planner-goods'))enteredGoods();await pending;return path.includes('planner-goods')?{rows:[]}:{snapshot:{rows:[],months:[]},workshop:'1',allowed:['1','2'],manager:true,admin:true}});const task=x.load();await goodsStarted;assert.equal(x.vars.plannerState.value,'ready');finish();await task;assert.equal(x.vars.plannerState.value,'ready')})
