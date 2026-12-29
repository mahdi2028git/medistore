import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createVisibleLiveRefresh} from '../shared/visible-live-refresh.mjs'
function harness(){
 let time=0,id=0;const jobs=new Map(),win=new EventTarget(),doc=new EventTarget()
 win.navigator={onLine:true};doc.visibilityState='visible'
 win.setTimeout=(fn,ms)=>{jobs.set(++id,{fn,at:time+ms});return id}
 win.clearTimeout=id=>jobs.delete(id)
 const advance=async ms=>{time+=ms;for(const [id,job] of jobs)if(job.at<=time){jobs.delete(id);job.fn()}for(let i=0;i<5;i++)await Promise.resolve()}
 return {win,doc,jobs,advance,now:()=>time,random:()=>0.5}
}
test('visible live loop throttles focus, runs after initial interval and stops while hidden or disconnected',async()=>{
 const h=harness();let reads=0,eligible=true
 const loop=createVisibleLiveRefresh({...h,refresh:async()=>{reads++},enabled:()=>eligible,interval:60000})
 loop.start();h.win.dispatchEvent(new Event('focus'));assert.equal(reads,0)
 await h.advance(60000);assert.equal(reads,1)
 h.win.dispatchEvent(new Event('focus'));assert.equal(reads,1)
 h.doc.visibilityState='hidden';h.doc.dispatchEvent(new Event('visibilitychange'));await h.advance(300000);assert.equal(reads,1)
 h.doc.visibilityState='visible';h.doc.dispatchEvent(new Event('visibilitychange'));await h.advance(0);assert.equal(reads,2)
 h.win.navigator.onLine=false;h.win.dispatchEvent(new Event('offline'));await h.advance(300000);assert.equal(reads,2)
 eligible=false;h.win.navigator.onLine=true;h.win.dispatchEvent(new Event('online'));await h.advance(0);assert.equal(reads,2)
 eligible=true;await h.advance(60000);assert.equal(reads,3)
 loop.stop();await h.advance(600000);h.win.dispatchEvent(new Event('focus'));assert.equal(reads,3)
})
test('polling backoff and request serialization',async()=>{
 const h=harness();let reads=0,finish
 const loop=createVisibleLiveRefresh({...h,interval:60000,refresh:()=>{reads++;return new Promise(r=>finish=r)}})
 loop.start();await h.advance(60000);assert.equal(reads,1)
 h.win.dispatchEvent(new Event('focus'));await h.advance(60000);assert.equal(reads,1)
 finish(false);await h.advance(0);await h.advance(119999);assert.equal(reads,1)
 await h.advance(1);assert.equal(reads,2);finish(true);await h.advance(0)
 await h.advance(60000);assert.equal(reads,3);loop.stop();finish(true);await h.advance(0);assert.equal(h.jobs.size,0)
})
test('previously manual report and administration entry points use visible automatic reads while preserving actions',()=>{
 const paths=["../components/PlanningStaffManager.vue","../components/SabaCapacityOverview.vue","../components/SabaPaperHistory.vue","../components/SabaWorkshopSummary.vue","../components/SabaSelectedDayProduction.vue","../pages/saba-flow-review.vue","../pages/saba-production-review.vue","../pages/saba-set-capacity-report.vue","../components/SabaCommercialPlan.vue","../components/Storefront.vue","../pages/dashboard.vue","../pages/surveys.vue","../components/SabaTargetCalendarBoard.vue","../components/CustomerOrderReadiness.vue","../pages/saba-operator-report-review.vue","../pages/saba-cutting-daily.vue"]
 for(const path of paths){
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  assert.match(source,/useVisibleLiveRefresh\(/,path)
  assert.doesNotMatch(source,/<button[^>]*@click="(?:load\(?\)?|refresh)"[^>]*>به‌روزرسانی(?: سفارش‌ها| گزارش)?<\/button>/,path)
 }
 const calendar=readFileSync(new URL('../components/SabaTargetCalendarBoard.vue',import.meta.url),'utf8')
 assert.match(calendar,/mayRead=.*!dirty\.value.*!editing\.value.*!drag\.value/)
 assert.match(calendar,/انصراف از پیش‌نویس/)
 const reports=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8')
 assert.match(reports,/mayReadReports=.*!ownerTarget\.value.*!approveSelected\.value/)
 assert.doesNotMatch(reports,/SabaSavedViewControls/)
 assert.match(reports,/SabaReportUploadCompare/)
})

test('confirmed changes trigger a debounced immediate read instead of waiting for the polling interval',async()=>{
 const h=harness();let reads=0,eligible=true
 const loop=createVisibleLiveRefresh({...h,interval:120000,enabled:()=>eligible,refresh:async()=>{reads++}})
 loop.start();await h.advance(5000);loop.invalidate();loop.invalidate();await h.advance(749);assert.equal(reads,0);await h.advance(1);assert.equal(reads,1)
 eligible=false;loop.invalidate();await h.advance(2000);assert.equal(reads,1)
 eligible=true;h.win.dispatchEvent(new Event('focus'));await h.advance(0);assert.equal(reads,2)
 loop.stop()
})
