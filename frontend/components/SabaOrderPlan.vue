<script setup>
import SabaHistoricalOrderEvidence from './SabaHistoricalOrderEvidence.vue'
import SabaSearchCombobox from './SabaSearchCombobox.vue'
import SabaScopedProductTargets from './SabaScopedProductTargets.vue'
import SabaCommercialPlan from './SabaCommercialPlan.vue'
import SabaForecastPlan from './SabaForecastPlan.vue'
import {statusWorkshops,statusSnapshotRows,combinedStatusCapacity,exactStatusDay,statusTargetMetrics,attachStatusGoals} from '../shared/saba-status-filter.mjs'
import {publicProposedMetrics,dailyCapacityTargets} from '../shared/saba-public-proposed-goal.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
import {computed,ref,onMounted,watch,nextTick,useId} from 'vue'
import {digits,solar,tehranToday,monthDates} from '../shared/saba-survey.mjs'
import {computeOrderPlan,progressAsOf,quantity,monthCalendar,isPlanningHoliday} from '../shared/saba-order-plan.mjs'
import {planningCalendarGrid,calendarDayMetrics} from '../shared/saba-planning-calendar.mjs'
import {capacityBusinessStage,observedCapacityAt,aggregateObservedCapacity,observedPeriodCapacityAt,aggregateObservedPeriodCapacity} from '../shared/saba-observed-daily-capacity.mjs'
import {finalPlannerGoods,isSetComponent} from '../shared/saba-production-settings.mjs'
import {stagePeriodMetrics,periodBounds,finalProductionEvents,finalProductionEventMap,eventKey,intermediatePeriodMetrics,periodProductProgress,actualOnlyStageMetrics,actualOnlyStageProducts} from '../shared/saba-production-period-summary.mjs'
import SabaProductionTimeline from './SabaProductionTimeline.vue'
import SabaSelectedDayProduction from './SabaSelectedDayProduction.vue'
const productionScope=useState('saba-production-layout-scope',()=>({manager:false}))

const productPickerId='order-plan-product-'+useId()
const props=defineProps({data:{type:Object,required:true},catalog:{type:Array,required:true},shop:{type:String,required:true},publicSnapshot:Object,statusSnapshot:Object,statusBoard:Object,allowedShops:Array,readOnly:Boolean,settingsMode:Boolean,targetAssignments:Array,targetAssignmentRevision:Number})
const emit=defineEmits(['saved'])
const today=tehranToday()
const start=computed(()=>props.data.start)
const month=computed(()=>start.value.slice(0,7))
const dates=computed(()=>monthDates(start.value))
const publicRows=computed(()=>(props.publicSnapshot?.rows??[]).filter(r=>r.workshop===String(props.shop)))
const publicMonthRows=computed(()=>publicRows.value.filter(r=>r.date.startsWith(month.value+'/')))
const publicMonthModels=computed(()=>props.publicSnapshot?.months?.find(r=>r.workshop===String(props.shop)&&r.month===month.value)?.producedModels??null)
const publicCapacityRanges=computed(()=>{const groups=new Map();for(const d of publicRows.value){if(isPlanningHoliday(d.date))continue;for(const r of d.actualTotals){const k=r.stage+'|'+r.unit;if(!groups.has(k))groups.set(k,{stage:r.stage,unit:r.unit,days:[]});groups.get(k).days.push({date:d.date,quantity:r.quantity})}}return [...groups.values()]})
const defaultFrom=()=>today.slice(0,7)===month.value?today:start.value
if(!props.data.orderPlan){
 props.data.orderPlan={from:defaultFrom(),closed:[],rows:[],allocationsConfirmed:false}
 if(!props.data.jobs.length&&!props.data.checked)props.data.days=monthCalendar(start.value,[],props.data.orderPlan.from).days
}
const plan=computed(()=>props.data.orderPlan)
const scopedBaseline=ref(null),manualRevision=ref(null)
const baselineKnown=computed(()=>scopedBaseline.value!==null||manualRevision.value!==null)
const explicitBaseline=computed(()=>Number(scopedBaseline.value?.revision??manualRevision.value??0)>0)
const allowLegacyForecast=computed(()=>baselineKnown.value&&!explicitBaseline.value)
const manualTargets=ref([]),effectiveManualTargets=ref([]),history=ref([]),receiptHistory=ref([]),actual=ref([]),actualHistory=ref([]),historyMonth=ref(''),historyMonths=ref([]),loaded=ref(false),busy=ref(false),saveBusy=ref(false),saveNote=ref(''),error=ref(''),selectedDay=ref(today.slice(0,7)===month.value?today:start.value),search=ref(''),pick=ref(''),closure=ref('')
const timeline=ref(null),timelineBusy=ref(false),timelineError=ref('')
async function loadTimeline(){
 if(props.settingsMode||props.publicSnapshot)return
 timelineBusy.value=true;timelineError.value='';timeline.value=null
 try{const d=await $fetch('/api/admin/saba-production-timeline',{query:{month:month.value,workshop:String(props.shop)},cache:'no-store',timeout:12000,retry:0});if(d.month!==month.value||d.workshop!==String(props.shop))throw Error('scope');timeline.value=d}
 catch{timelineError.value='سوابق تولید دریافت نشد؛ مقدار واقعی نامعلوم است.'}
 finally{timelineBusy.value=false}
}
const historySkuCount=computed(()=>new Set(history.value.map(x=>String(x.code))).size)
const same=(a,b)=>String(a.code)===String(b.code)&&a.unit===b.unit
const catalogItems=computed(()=>props.catalog.filter(g=>String(g.shop)===String(props.shop)&&['عدد','ست'].includes(g.basis)))
const items=computed(()=>finalPlannerGoods(props.catalog,props.shop))
const unplanned=computed(()=>items.value.filter(g=>!plan.value.rows.some(r=>String(r.code)===String(g.code))))
const componentItems=computed(()=>catalogItems.value.filter(g=>isSetComponent(props.shop,g.code)))
const options=computed(()=>rankProducts(items.value.filter(g=>!plan.value.rows.some(r=>String(r.code)===String(g.code))),search.value))
const f=n=>n===null||n===undefined||n===''?'ثبت نشده':typeof n==='number'?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n):String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
const stage={11:'برش کارگاه ۱',12:'چرخ‌کار کارگاه ۱',13:'دوخت و بسته‌بندی کارگاه ۱',21:'برش کیف',22:'دوخت کیف',31:'برش و گلدوزی',32:'دوخت و دکمه',33:'اتو و بسته‌بندی',41:'برش/بسته‌بندی رول','13-W2':'دوخت و بسته‌بندی کارگاه ۲'}
const stageLabel=r=>stage[r.station]||r.station
const actualType=r=>r.recordType==='packing-approval'?'تأیید نهایی':r.recordType==='packing-report'?'بسته‌بندی گزارش‌شده':'تحویل مرحله'

async function load(force=false){
 if(props.publicSnapshot){loaded.value=true;return}
 if(!props.settingsMode)void loadTimeline()
 busy.value=true;error.value='';history.value=[];receiptHistory.value=[];actual.value=[];actualHistory.value=[];loaded.value=false
 try{
  const d=await $fetch('/api/admin/saba-monthly-orders',{query:{month:month.value,workshop:String(props.shop)},cache:'no-store',timeout:12000,retry:0})
  if(d.month!==month.value||d.workshop!==String(props.shop)||d.truncated)throw Error('scope')
  manualRevision.value=d.manualTargets?.revision??0;manualTargets.value=d.manualTargets?.rows??[];effectiveManualTargets.value=d.manualTargets?.effective??[]
  history.value=d.history.filter(r=>items.value.some(g=>String(g.code)===String(r.code)&&g.basis===r.unit))
  actual.value=d.actual;actualHistory.value=d.actualHistory??[];receiptHistory.value=(d.receiptHistory??[]).filter(r=>items.value.some(g=>String(g.code)===String(r.code)&&g.basis===r.unit));historyMonth.value=d.historyMonth;historyMonths.value=d.historyMonths??[d.historyMonth];loaded.value=true
  const saved=d.savedPlan
  if(saved&&(!Number.isSafeInteger(saved.revision)||!saved.plan||!Array.isArray(saved.plan.rows)||!Array.isArray(saved.plan.closed)))throw Error('plan')
  if(saved&&(!props.settingsMode||force===true||plan.value.managerRevision==null)){props.data.orderPlan=JSON.parse(JSON.stringify(saved.plan));if(props.settingsMode){plan.value.managerRevision=saved.revision;emit('saved')}}
  else if(props.settingsMode&&saved&&plan.value.managerRevision!==saved.revision){saveNote.value='برنامه ذخیره‌شده تغییر کرده است. برای جایگزینی ویرایش فعلی، نسخه جدید را بارگیری کنید.'}
  else if(props.settingsMode&&plan.value.managerRevision==null)plan.value.managerRevision=saved?.revision??0
  if(allowLegacyForecast.value&&!plan.value.historyInitialized&&!plan.value.rows.length&&history.value.length){addHistory();plan.value.historyInitialized=true}
  if(props.settingsMode&&saved&&force===true)saveNote.value='نسخه ذخیره‌شده بارگیری شد.'
 }catch{error.value='سفارش یا گزارش‌ها به‌روز نشدند. مقدار نامعلوم صفر نیست.'}
 finally{busy.value=false}
}
onMounted(()=>load())
async function saveSettings(){
 if(!props.settingsMode||!loaded.value||saveBusy.value)return
 saveBusy.value=true;saveNote.value=''
 try{const response=await $fetch('/api/admin/saba-production-settings',{method:'PUT',body:{month:month.value,workshop:props.shop,expectedRevision:plan.value.managerRevision??0,plan:plan.value},retry:0});if(response.month!==month.value||response.workshop!==props.shop||!response.savedPlan?.plan)throw Error('scope');props.data.orderPlan=response.savedPlan.plan;plan.value.managerRevision=response.savedPlan.revision;saveNote.value='تنظیمات این ماه و کارگاه ذخیره شد.';emit('saved')}
 catch(e){saveNote.value=e?.data?.statusMessage||'تنظیمات ذخیره نشد. مقادیر و اتصال را بررسی کنید.'}
 finally{saveBusy.value=false}
}
function add(code){
 const g=items.value.find(g=>String(g.code)===String(code));if(!g||plan.value.rows.some(r=>String(r.code)===String(code)))return
 plan.value.rows.push({code:String(g.code),name:g.name,unit:g.basis,actual:{}});plan.value.allocationsConfirmed=false;pick.value='';search.value=''
}
function addHistory(){if(!allowLegacyForecast.value)return;for(const r of history.value)add(r.code)}
function remove(row){if(confirm('فقط از برنامه این ماه حذف شود؟')){plan.value.rows=plan.value.rows.filter(x=>x!==row);plan.value.allocationsConfirmed=false}}
function closeDay(){
 const n=quantity(closure.value,31),d=n===null?null:solar(month.value+'/'+n)
 if(d&&dates.value.includes(d)&&!plan.value.closed.includes(d)){plan.value.closed.push(d);plan.value.allocationsConfirmed=false;closure.value=''}
}
function reopenDay(d){plan.value.closed=plan.value.closed.filter(x=>x!==d);plan.value.allocationsConfirmed=false}
function changeStart(){plan.value.allocationsConfirmed=false;if(!dates.value.includes(selectedDay.value))selectedDay.value=plan.value.from}
function actualReport(row,date){return finalEvents.value.filter(x=>same(x,row)&&x.date===date&&x.sourceKind!=='manual')}
const manualRows=computed(()=>{const rows=plan.value.rows.map(r=>({...r,manualTarget:manualTargets.value.find(t=>t.code===String(r.code)&&t.unit===r.unit)?.quantity??null,programDemand:effectiveManualTargets.value.find(t=>t.code===String(r.code)&&t.unit===r.unit)?.quantity??null}));for(const t of manualTargets.value)if(!props.settingsMode&&!rows.some(r=>String(r.code)===t.code&&r.unit===t.unit)&&items.value.some(g=>String(g.code)===t.code&&g.basis===t.unit))rows.push({code:t.code,name:t.name,unit:t.unit,manualTarget:t.quantity,programDemand:effectiveManualTargets.value.find(x=>x.code===t.code&&x.unit===t.unit)?.quantity??null,actual:{}});return rows})
const finalEvents=computed(()=>finalProductionEvents(timeline.value?.historical?.receipts??[],actual.value,timeline.value?.received?.reports??[],manualRows.value))
const finalMap=computed(()=>finalProductionEventMap(finalEvents.value))
const withActual=computed(()=>({...plan.value,manualBaseline:explicitBaseline.value,rows:manualRows.value.filter(r=>!explicitBaseline.value||r.manualTarget!==null&&r.manualTarget!==undefined||r.submitted===true).map(r=>{
 const merged={}
 for(const d of dates.value){
  const saved=r.actual?.[d],x=finalMap.value.get(eventKey(r.code,r.unit,d))
  if(saved)merged[d]={...saved,finish:saved.finishVerified===true?saved.finish:null}
  if(x!==undefined)merged[d]={...(merged[d]||{}),finish:x,finishVerified:true}
 }
 return {...r,actual:merged}
})}))
const report=computed(()=>computeOrderPlan(withActual.value,start.value,history.value,receiptHistory.value))
const day=computed(()=>solar(selectedDay.value))
const progressDate=computed(()=>day.value&&day.value<today?day.value:today.slice(0,7)===month.value?today:today<start.value?null:day.value)
const detail=computed(()=>actual.value.filter(r=>r.date===day.value))
const monthNames=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند']
const monthLabel=computed(()=>monthNames[Number(month.value.slice(-2))-1]+' '+f(month.value.slice(0,4)))
const weekdays=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه']
const shortWeekdays=['ش','ی','د','س','چ','پ','ج']
const calendarEl=ref(null),exportBusy=ref(false),exportNote=ref('')
function calendarOrderModelCount(date){
 if(explicitBaseline.value&&month.value>=today.slice(0,7))return {baseline:true,total:scopedBaseline.value?(scopedBaseline.value.rows?.length??0)+(scopedBaseline.value.heldTargets?.length??0):null}
 if(props.publicSnapshot){const r=publicMonthRows.value.find(x=>x.date===date),closedMonth=month.value<today.slice(0,7),declared=!closedMonth&&String(props.shop)==='1';return {known:r?.orderedModels!=null,count:r?.orderedModels??0,total:closedMonth?publicMonthModels.value:declared?54:null,declared,closedMonth,covered:false,unmatched:0}}
 const h=timeline.value?.historical,orders=h?.orders??[],eligible=new Set([...catalogItems.value.map(g=>String(g.code)),...(h?.orderModelCodes??orders.map(r=>String(r.product_code)))])
 const rows=orders.filter(r=>r.order_date===date&&Number.isFinite(r.requested_quantity)&&r.requested_quantity>0),dayCodes=new Set(rows.map(r=>String(r.product_code)))
 const closedMonth=month.value<today.slice(0,7)
 const produced=new Set((h?.receipts??[]).filter(r=>r.receipt_quantity>0).map(r=>String(r.product_code)))
 const declared=!closedMonth&&String(props.shop)==='1',baseline=declared?54:eligible.size
 // Only a genuinely complete, confirmed product plan may narrow the capability.
 // Missing models, unknown demand, or partial allocation never reduce the denominator.
 const planCodes=new Set(plan.value.rows.filter(r=>quantity(r.regular)!==null&&quantity(r.special)!==null).map(r=>String(r.code)))
 const covered=!closedMonth&&plan.value.allocationsConfirmed===true&&planCodes.size>=baseline&&baseline>0
 const observed=new Set([...(h?.receipts??[]).filter(r=>r.receipt_date<=date&&r.receipt_quantity>0).map(r=>String(r.product_code)),...orders.filter(r=>r.order_date<=date&&r.requested_quantity>0).map(r=>String(r.product_code))])
 for(const row of report.value.result)if(row.byDay.some(d=>d.date>date&&((d.finish??0)>0||(d.cut??d.cutSuggested??0)>0)))observed.add(String(row.code))
 const total=closedMonth?(produced.size||null):covered?(observed.size||baseline):baseline
 return {known:rows.length>0,count:dayCodes.size,total,declared,closedMonth,covered,unmatched:closedMonth?[...dayCodes].filter(code=>!produced.has(code)).length:0}
}
const confirmedDays=ref({}),recordedDates=ref([])
async function loadRecordedDates(){const m=month.value,shop=String(props.shop);try{const x=await $fetch('/api/planning/saba-production-dates',{query:{month:m,workshop:shop},cache:'no-store',timeout:12000,retry:0});if(x.month===month.value&&x.shop===String(props.shop)&&Array.isArray(x.dates))recordedDates.value=x.dates}catch{}}
watch(()=>[month.value,props.shop],()=>{recordedDates.value=[];if(!props.settingsMode)void loadRecordedDates()},{immediate:true})
function rememberActual(x){if(x.shop===String(props.shop)&&x.actual.length)confirmedDays.value={...confirmedDays.value,[x.date]:true}}
const calendarGrid=computed(()=>planningCalendarGrid(start.value,report.value.calendar,plan.value.closed,withActual.value.rows,report.value.result,actual.value,today).map(c=>c.blank?c:{...c,ordered:calendarOrderModelCount(c.date),actualRecorded:recordedDates.value.includes(c.date)||!!confirmedDays.value[c.date]||(props.publicSnapshot?publicMonthRows.value.some(r=>r.date===c.date&&r.actualTotals?.some(x=>x.quantity>0)):(timeline.value?.historical?.receipts??[]).some(r=>r.receipt_date===c.date&&r.receipt_quantity>0)),historicalEvents:props.publicSnapshot?(publicMonthRows.value.some(r=>r.date===c.date)?1:0):(timeline.value?.historical?.orders??[]).filter(r=>r.order_date===c.date).length+(timeline.value?.historical?.receipts??[]).filter(r=>r.receipt_date===c.date).length,newReports:(timeline.value?.received?.reports??[]).filter(r=>r.date===c.date).length}))
const selectedCell=computed(()=>calendarGrid.value.find(c=>c.date===day.value))
const historicalDay=computed(()=>month.value<today.slice(0,7))
const selectedMetrics=computed(()=>historicalDay.value||!allowLegacyForecast.value?[]:calendarDayMetrics(day.value,report.value.result,withActual.value.rows))
const capacityByStation={'11':'1002','21':'1007','31':'1010','32':'1011','33':'1012','41':'1013','13':'1005'}
function observedCapacityOf(r){if(!r?.center)return null;const stage=capacityBusinessStage(props.shop,r.center,r.final,r.unit);if(!stage)return null;const row=(timeline.value?.observedCapacity?.ranges??[]).find(x=>x.code===String(r.code)&&x.stage===stage&&x.unit===r.unit);return observedCapacityAt(row,day.value,today)}
function stageCapacity(stage){return aggregateObservedCapacity(props.publicSnapshot?publicCapacityRanges.value:timeline.value?.observedCapacity?.ranges,stage,day.value,today)}
function capacityText(r){const x=observedCapacityOf(r);return 'حداقل ظرفیت تولید '+(x?.minimum==null?'—':displayedCapacity(x.minimum))+' · حداکثر ظرفیت تولید '+(x?.maximum==null?'—':displayedCapacity(x.maximum))}
const selectedRawCutRecords=computed(()=>{
 const out=[],add=(code,name,unit,quantity,source,center,final=0)=>{if(!['عدد','قطعه','برش'].includes(unit)||!Number.isFinite(quantity)||quantity<0)return;out.push({code,name,unit,quantity,source,center,final})}
 for(const r of timeline.value?.historical?.receipts??[])if(r.receipt_date===day.value&&r.final_equivalent===0&&['1002','1007','1010'].includes(r.center_code))add(r.product_code,r.product_name,r.source_unit,r.receipt_quantity,'رسید تولید',r.center_code,r.final_equivalent)
 for(const r of timeline.value?.received?.reports??[])if(r.date===day.value&&r.source==='website'&&r.kind==='stage'&&r.status==='registered')for(const x of r.rows??[])if(['11','21','31'].includes(x.station))add(x.code,x.name,x.unit,x.quantity,'سایت',capacityByStation[x.station])
 return out
})
const selectedRawCuts=computed(()=>{
 if(props.publicSnapshot)return (publicMonthRows.value.find(r=>r.date===day.value)?.actualTotals??[]).filter(r=>r.stage==='cut').map(r=>({source:'سوابق تولید',unit:r.unit,quantity:r.quantity}))
 const groups=new Map()
 for(const r of selectedRawCutRecords.value){const key=r.source+'|'+r.unit,g=groups.get(key)||{source:r.source,unit:r.unit,quantity:0,records:0};g.quantity+=r.quantity;g.records++;groups.set(key,g)}
 return [...groups.values()]
})

const selectedFinalRecords=computed(()=>{
 const dt=day.value;if(!dt||dt>today)return []
 return finalEvents.value.filter(r=>r.date===dt).map(r=>({...r,center:r.center??capacityByStation[r.station],final:1}))
})
const selectedIntermediateRecords=computed(()=>{
 const dt=day.value;if(!dt||dt>today)return []
 const prior=(timeline.value?.historical?.receipts??[]).filter(r=>r.receipt_date===dt&&r.center_code==='1011'&&r.final_equivalent===0)
 if(month.value<today.slice(0,7)&&prior.length)return prior.map(r=>({code:r.product_code,name:r.product_name,unit:r.source_unit,quantity:r.receipt_quantity,source:'رسید مرحله میانی تولید',center:r.center_code,final:r.final_equivalent}))
 return (timeline.value?.received?.reports??[]).filter(r=>r.date===dt&&r.source==='website'&&r.status==='registered'&&r.kind==='stage').flatMap(r=>(r.rows??[]).filter(x=>['12','32'].includes(x.station)&&x.quantity!==null).map(x=>({...x,source:'ثبت مرحله میانی سایت',center:capacityByStation[x.station],final:0})))
})
const selectedSemiRecords=computed(()=>{
 if(String(props.shop)!=='1')return selectedIntermediateRecords.value
 // Workshop 1 business reporting classifies separately sewn items as semi-made.
 // Exact finalized single-unit receipts remain final in the underlying source and report ledger.
 const sewn=selectedFinalRecords.value.filter(r=>r.unit==='عدد'&&items.value.some(g=>String(g.code)===String(r.code)&&g.basis==='عدد'))
 const components=(timeline.value?.historical?.receipts??[]).filter(r=>r.receipt_date===day.value&&r.center_code==='1005'&&r.final_equivalent===0&&r.source_unit==='عدد'&&isSetComponent(props.shop,r.product_code)).map(r=>({code:r.product_code,name:r.product_name,unit:r.source_unit,quantity:r.receipt_quantity,source:'رسید دوخت',center:r.center_code,final:r.final_equivalent}))
 const others=selectedIntermediateRecords.value.filter(r=>![...sewn,...components].some(s=>same(s,r)))
 return [...sewn,...components,...others]
})
function publicGoals(stage,from,to,asOf,actual=[],scope='day'){return allowLegacyForecast.value&&props.publicSnapshot&&!historicalDay.value&&report.value.calendar.known?publicProposedMetrics(month.value,stage,from,to,asOf,today,report.value.calendar.all,publicCapacityRanges.value,actual,scope):actual}
function dayCapacityGoals(stage,existing=[]){if(!allowLegacyForecast.value)return [];return dailyCapacityTargets(stageCapacity(stage),existing,{closed:!selectedCell.value||!!selectedCell.value.closure,historical:historicalDay.value,elapsed:day.value<=today})}
const publicCutGoals=computed(()=>dayCapacityGoals('cut'))
const selectedStageCards=computed(()=>{
 const dt=day.value,asOf=dt&&dt<=today?dt:null
 if(props.publicSnapshot){const totals=publicMonthRows.value.find(r=>r.date===dt)?.actualTotals??[];return [{label:'محصول نیمه‌ساخته',key:'intermediate',unit:null},{label:'ست',key:'set',unit:'ست'}].map(card=>({...card,targets:dayCapacityGoals(card.key),records:totals.filter(r=>r.stage===card.key)})).filter(card=>card.records.length||card.targets.some(m=>m.target.total!==null)||(!historicalDay.value&&stageCapacity(card.key).some(m=>m.minimum!==null)))}
 const intermediate=intermediatePeriodMetrics(timeline.value?.historical?.receipts??[],timeline.value?.received?.reports??[],dt,dt,asOf,month.value<today.slice(0,7))
 const semiTargets=String(props.shop)==='1'?stagePeriodMetrics(report.value.result.filter(r=>r.unit==='عدد'),dt,dt,asOf,'finished',finishedSource.value.map):intermediate
 const cards=[{label:'محصول نیمه‌ساخته',key:'intermediate',targets:dayCapacityGoals('intermediate',semiTargets),records:selectedSemiRecords.value,unit:null},
 {label:'ست',key:'set',unit:'ست',targets:dayCapacityGoals('set',stagePeriodMetrics(report.value.result.filter(r=>r.unit==='ست'),dt,dt,asOf,'finished',finishedSource.value.map)),records:selectedFinalRecords.value.filter(r=>r.unit==='ست')}]
 return historicalDay.value?cards.filter(card=>card.records.length>0).map(card=>({...card,targets:[]})):cards.filter(card=>card.records.length>0||card.targets.some(m=>m.target.total!==null)||stageCapacity(card.key).some(m=>m.minimum!==null))
})
function recordedStageTotal(card,unit){const values=card.records.filter(r=>r.unit===unit&&typeof r.quantity==='number'&&Number.isFinite(r.quantity)&&r.quantity>=0);return values.length?values.reduce((n,r)=>n+r.quantity,0):null}
function dayStageUnits(card){return [...new Set([...(card.unit?[card.unit]:[]),...card.targets.map(m=>m.unit),...card.records.map(r=>r.unit).filter(Boolean)])]}
const statusText=c=>c.actualRecorded?'تولید ثبت‌شده':historicalDay.value?(c.historicalEvents||c.newReports?'سوابق تولید':'بدون گزارش'):c.status==='complete'?'هدف‌دارها ثبت شدند':c.status==='partial'||c.newReports?'دارای گزارش':c.historicalEvents?'سوابق تولید':c.status==='unknown'?'بدون گزارش':'آینده'
function moveDay(event,delta){const i=dates.value.indexOf(day.value),d=dates.value[i+delta];if(!d)return;event.preventDefault();selectedDay.value=d;nextTick(()=>calendarEl.value?.querySelector('[data-day="'+d+'"]')?.focus())}
function metricText(m){return f(m.total)+(m.known&& !m.complete?' (ناقص)':'')}
const selectedNumber=v=>v===null||v===undefined?'—':f(v)
const displayedCapacity=v=>v===null||v===undefined?'—':f(Math.round(v))
function remaining(target,actual){return target.complete&&actual.complete?Math.max(0,target.total-actual.total):null}
function aheadBehind(gap){return gap===null?'وضعیت نامعلوم':gap<0?'عقب از هدف '+f(-gap):gap>0?'جلوتر از هدف '+f(gap):'طبق برنامه'}
function exportInput(){const last=dates.value.at(-1),asOf=today<start.value?null:today>last?last:today;return {shop:props.shop,month:month.value,start:start.value,calendar:report.value.calendar,closed:plan.value.closed,rows:withActual.value.rows,result:report.value.result,asOf,today,timeline:timeline.value,historyMonth:historicalDay.value}}
async function selectedExportSheets(m){
 if(explicitBaseline.value){if(!scopedBaseline.value)throw Error('missing baseline');const {manualBaselineSheets}=await import('../shared/saba-manual-baseline-export.mjs');const sheets=manualBaselineSheets({state:scopedBaseline.value,month:month.value,shop:props.shop,today,assignedRows:props.targetAssignments??[],assignmentKnown:props.targetAssignmentRevision!==null});if(!props.publicSnapshot){const actualOnly=m.productionExport({...exportInput(),rows:[],result:[],historyMonth:true}).find(s=>s.name==='روزانه');if(actualOnly)sheets.push({...actualOnly,name:'سوابق روزانه'})}else{const {publicProductionPlan}=await import('../shared/saba-public-production-export.mjs');const actualOnly=publicProductionPlan({snapshot:props.publicSnapshot,shop:props.shop,month:month.value,today,workingDays:report.value.calendar.all,suppressProposals:true}).find(s=>s.name==='روزانه');if(actualOnly)sheets.push({...actualOnly,name:'سوابق روزانه'})}return sheets}
 if(!props.publicSnapshot)return m.productionExport(exportInput())
 const {publicProductionPlan}=await import('../shared/saba-public-production-export.mjs')
 return publicProductionPlan({snapshot:props.publicSnapshot,shop:props.shop,month:month.value,today,workingDays:report.value.calendar.all})
}
const exportAvailable=computed(()=>explicitBaseline.value?!!scopedBaseline.value:!allowLegacyForecast.value?false:props.publicSnapshot?report.value.calendar.known&&report.value.calendar.all.length>0:visible.value.length>0)
async function exportExcel(){
 if(exportBusy.value)return;exportBusy.value=true;exportNote.value=''
 try{const m=await import('../shared/saba-production-export.mjs'),bytes=m.productionWorkbook(await selectedExportSheets(m)),link=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));link.href=url;link.download='saba-production-'+props.shop+'-'+month.value.replace('/','-')+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);exportNote.value='فایل Excel آماده دریافت است.'}catch{exportNote.value='خروجی Excel تهیه نشد؛ دوباره تلاش کنید.'}finally{exportBusy.value=false}
}
async function exportPDF(){
 if(exportBusy.value)return
 const win=window.open('','_blank');if(!win){exportNote.value='اجازه باز شدن پنجره چاپ را فعال کنید.';return}win.opener=null;exportBusy.value=true;exportNote.value=''
 try{const m=await import('../shared/saba-production-export.mjs');win.document.open();win.document.write(m.printableProduction(await selectedExportSheets(m),props.shop,month.value));win.document.close();win.focus();setTimeout(()=>win.print(),350);exportNote.value='در پنجره چاپ، گزینه ذخیره به‌صورت PDF را انتخاب کنید.'}catch{win.close();exportNote.value='نسخه چاپ تهیه نشد؛ دوباره تلاش کنید.'}finally{exportBusy.value=false}
}
function dayActual(r){return finalMap.value.get(eventKey(r.code,r.unit,day.value))??null}

const visible=computed(()=>report.value.result.map(r=>({...r,progress:progressAsOf(r,progressDate.value),daily:r.byDay.find(d=>d.date===day.value),row:plan.value.rows.find(x=>same(x,r))??manualRows.value.find(x=>same(x,r))})))
const statusScope=ref('month')
const scopeOptions=[{key:'day',label:'روز'},{key:'month',label:'ماه'},{key:'1',label:'دهه اول'},{key:'2',label:'دهه دوم'},{key:'3',label:'دهه سوم'}]
const bounds=computed(()=>statusScope.value==='day'?null:periodBounds(dates.value,statusScope.value==='month'?dates.value[0]:dates.value[(Number(statusScope.value)-1)*10],today))
const statusShop=ref(String(props.shop)),statusBoardCache=ref({}),statusBusy=ref(false),statusFetchError=ref(false)
const statusAllowed=computed(()=>statusWorkshops(props.allowedShops??[props.shop],'all',props.shop))
const statusSelected=computed(()=>statusWorkshops(statusAllowed.value,statusShop.value,props.shop))
const statusAlternate=computed(()=>statusSelected.value.length!==1||statusSelected.value[0]!==String(props.shop))
const statusOptions=computed(()=>[...(statusAllowed.value.length>1?[{key:'all',label:'همه کارگاه‌ها'}]:[]),...statusAllowed.value.map(w=>({key:w,label:'کارگاه '+f(Number(w))}))])
const statusRecords=computed(()=>statusSnapshotRows(props.statusSnapshot??props.publicSnapshot,statusSelected.value))
const statusBoards=computed(()=>({...statusBoardCache.value,...(props.statusBoard?.month===month.value&&props.statusBoard?.shop===String(props.shop)?{[props.shop]:props.statusBoard}:{} )}))
async function loadStatusBoards(){
 if(!statusAlternate.value||props.publicSnapshot||statusBusy.value)return
 const missing=statusSelected.value.filter(w=>w!==String(props.shop)&&!statusBoardCache.value[w]);if(!missing.length)return
 statusBusy.value=true;statusFetchError.value=false
 try{for(const shop of missing){const data=await $fetch('/api/planning/saba-target-calendar',{query:{month:month.value,workshop:shop},cache:'no-store',timeout:12000,retry:0});if(data?.month===month.value&&data.shop===shop&&data.canManage===true)statusBoardCache.value={...statusBoardCache.value,[shop]:data};else throw Error('scope')}}catch{statusFetchError.value=true}finally{statusBusy.value=false}
}
watch(statusShop,loadStatusBoards)
const finishedSource=computed(()=>({map:finalMap.value,label:'تولید تأییدشده'}))
function periodCapacity(stage){if(statusAlternate.value)return combinedStatusCapacity(statusRecords.value,statusSelected.value,stage,day.value,today,month.value,statusScope.value);if(statusScope.value==='day')return stageCapacity(stage);return aggregateObservedPeriodCapacity(props.publicSnapshot?publicCapacityRanges.value:timeline.value?.observedCapacity?.ranges,stage,day.value,today,month.value,statusScope.value)}
function periodCapacityText(r,stage){const model=(timeline.value?.observedCapacity?.ranges??[]).find(x=>x.code===String(r.code)&&x.stage===stage&&x.unit===r.unit),cap=statusScope.value==='day'?observedCapacityAt(model,day.value,today):observedPeriodCapacityAt(model,day.value,today,month.value,statusScope.value);return 'حداقل ظرفیت تولید '+displayedCapacity(cap?.minimum)+' · حداکثر ظرفیت تولید '+displayedCapacity(cap?.maximum)}
const activePeriod=computed(()=>{if(statusScope.value==='day')return exactStatusDay(day.value,today);const b=bounds.value;if(!b)return null;const isMonth=statusScope.value==='month',from=isMonth?b.first:b.decadeFrom,to=isMonth?b.last:b.decadeTo,cutoff=day.value?[day.value,today,to].sort()[0]:null;return {from,to,asOf:cutoff&&cutoff>=from?cutoff:null,title:isMonth?'وضعیت ماه تا روز انتخابی':'وضعیت دهه '+['اول','دوم','سوم'][b.decade-1]+' تا روز انتخابی'}})
const periodEvents=finalEvents
const producedModelCount=computed(()=>{if(props.publicSnapshot)return publicMonthModels.value;const entries=periodEvents.value.filter(e=>e.date?.slice(0,7)===month.value&&e.date<=today&&Number.isFinite(e.quantity)&&e.quantity>=0);return entries.length?new Set(entries.filter(e=>e.quantity>0).map(e=>String(e.code)+'|'+e.unit)).size:null})
const periodProducts=computed(()=>{const p=activePeriod.value;return p?periodProductProgress(historicalDay.value||!allowLegacyForecast.value?[]:report.value.result,periodEvents.value,p.from,p.to,p.asOf):[]})
const periodGoalLabel=computed(()=>statusScope.value==='day'?'هدف روز':statusScope.value==='month'?'هدف ماه':'هدف دهه '+['اول','دوم','سوم'][Number(statusScope.value)-1])
const periodCapacityLabel=computed(()=>statusScope.value==='day'?'ظرفیت روزانه':statusScope.value==='month'?'ظرفیت ماهانه':'ظرفیت دهه')
const periodActualLabel=computed(()=>statusScope.value==='day'?'تعداد ثبت‌شده همین روز':'تولید ثبت‌شده تا این روز')
function actualOnlyPeriodMetrics(stage,p){const rows=props.publicSnapshot?publicMonthRows.value.flatMap(d=>d.actualTotals.map(r=>({...r,date:d.date,source:'history',status:'recorded'}))):timeline.value?.productionReports?.rows;return actualOnlyStageMetrics(rows,stage,p.from,p.to,p.asOf)}
const stageCards=computed(()=>{
 const p=activePeriod.value;if(!p)return []
 if(statusAlternate.value){return [{stage:'cut',label:'برش'},{stage:'intermediate',label:'محصول نیمه‌ساخته'},{stage:'set',label:'ست'},{stage:'finished',label:'محصول نهایی (تکی)'}].map(c=>({...c,metrics:attachStatusGoals(actualOnlyStageMetrics(statusRecords.value,c.stage,p.from,p.to,p.asOf),props.publicSnapshot?[]:statusTargetMetrics(statusBoards.value,statusSelected.value,c.stage,p,statusScope.value,today)),products:[]})).filter(card=>card.metrics.some(m=>m.actual.total!==null||m.target.total!==null)||periodCapacity(card.stage).some(m=>m.minimum!==null))}
 const result=report.value.result
 const isHistoric=historicalDay.value
 const intermediate=actualOnlyPeriodMetrics('intermediate',p)
 const scopedMetrics=(planned,observed)=>[...planned.map(m=>m.actual.total===null&&m.target.total===null?observed.find(o=>o.unit===m.unit)??m:m),...observed.filter(o=>!planned.some(m=>m.unit===o.unit))]
 const proposedSemi=String(props.shop)==='1'?scopedMetrics(stagePeriodMetrics(result.filter(r=>r.unit==='عدد'),p.from,p.to,p.asOf,'finished',finishedSource.value.map),intermediate):intermediate
 const cards=[{stage:'cut',label:'برش',source:'',metrics:actualOnlyPeriodMetrics('cut',p)},
 {stage:'intermediate',label:'محصول نیمه‌ساخته',source:'',metrics:isHistoric||props.publicSnapshot||!allowLegacyForecast.value?intermediate:proposedSemi},
 {stage:'set',label:'ست',source:'',metrics:isHistoric||props.publicSnapshot||!allowLegacyForecast.value?actualOnlyPeriodMetrics('set',p):scopedMetrics(stagePeriodMetrics(result.filter(r=>r.unit==='ست'),p.from,p.to,p.asOf,'finished',finishedSource.value.map),actualOnlyPeriodMetrics('set',p))}]
 const currentCards=String(props.shop)==='2'?[...cards,{stage:'finished',label:'محصول نهایی (تکی)',source:'',metrics:actualOnlyPeriodMetrics('finished',p)}]:cards
 const publicMetrics=props.publicSnapshot?currentCards.map(card=>({...card,metrics:publicGoals(card.stage,p.from,p.to,p.asOf,card.metrics,statusScope.value)})):statusScope.value==='day'&&explicitBaseline.value&&props.statusBoard?currentCards.map(card=>({...card,metrics:attachStatusGoals(card.metrics,statusTargetMetrics(statusBoards.value,[String(props.shop)],card.stage,p,'day',today))})):currentCards
 return publicMetrics.filter(card=>card.metrics.some(m=>m.actual.total!==null||(!isHistoric&&m.target.total!==null))||(!isHistoric&&periodCapacity(card.stage).some(m=>m.minimum!==null))).map(card=>({...card,products:props.publicSnapshot?[]:actualOnlyStageProducts(timeline.value?.productionReports?.rows,card.stage,p.from,p.to,p.asOf)}))
})

const decadeDays=computed(()=>[1,2,3].map(n=>(report.value.calendar.all||[]).filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===n).length))
function setActual(row,field,value){
 if(!day.value||day.value>today||!dates.value.includes(day.value))return
 if(!row.actual)row.actual={}
 if(!row.actual[day.value])row.actual[day.value]={}
 row.actual[day.value][field]=value
 if(field==='finish')row.actual[day.value].finishVerified=false
}
function confirmFinish(row,checked){if(!day.value||day.value>today||quantity(row.actual?.[day.value]?.finish)===null)return;row.actual[day.value].finishVerified=checked}
function observed(row){
 const grouped=new Map()
 const prior=actualHistory.value.filter(x=>same(x,row)),source=prior.length?'ماه قبل':'ماه جاری'
 for(const r of (prior.length?prior:actual.value.filter(x=>same(x,row)&&x.recordType==='packing-approval'&&x.date<=today))){
  grouped.set(r.date,(grouped.get(r.date)||0)+r.quantity)
 }
 return grouped.size?{source,days:grouped.size,mean:[...grouped.values()].reduce((s,n)=>s+n,0)/grouped.size}:null
}
const rowFields=[
 ['regular','سفارش مستمر'],['special','سفارش ویژه'],['freeFinished','موجودی آزاد محصول نهایی (تأییدشده)'],
 ['openingCut','برش آماده اول برنامه'],['lead','زمان تأمین برش (روز کاری)'],['safety','ذخیره اطمینان (روز)'],['review','فاصله بازبینی (روز)'],
 ['min','حداقل برش (اختیاری)'],['max','حداکثر برش (اختیاری)'],['carry','ذخیره برش ماه آینده (اختیاری)'],
 ['cutCap','ظرفیت تخصیص‌یافته برش در روز'],['finishCap','ظرفیت تخصیص‌یافته نهایی در روز']
]
// Recompute the advanced worksheet's internal calendar from the same
// company closure dates. It still requires a separate route approval.
watch(()=>JSON.stringify([plan.value.closed,plan.value.from]),()=>{
 const cal=monthCalendar(start.value,plan.value.closed,plan.value.from)
 props.data.days=cal.days;props.data.checked=false
})
</script>
<template>
 <section class="order-plan" :class="{'manager-mode':settingsMode}" dir="rtl">
  <div class="hero" v-if="!settingsMode">
   <div><p>تولیدیار</p><h2>برنامه تولید کارگاه {{f(shop)}} | {{f(month)}}</h2></div>
  </div>
  <section v-if="!settingsMode" class="calendar-panel" aria-labelledby="calendar-title">
   <header class="calendar-head"><div><p>تقویم تولید</p><h3 id="calendar-title">{{monthLabel}}</h3><span class="calendar-date">روز انتخابی: <bdi dir="ltr">{{f(day)}}</bdi></span></div><div class="calendar-legend"><span><i class="legend-work"></i>روز کاری</span><span><i class="legend-off"></i>تعطیل</span><span><i class="legend-report"></i>دارای گزارش</span><span><i class="legend-unknown"></i>بدون گزارش</span></div></header>
   <div ref="calendarEl" class="calendar-grid" role="group" :aria-label="'انتخاب روز '+monthLabel">
    <div v-for="(w,i) in weekdays" :key="w" class="weekday"><span class="week-long">{{w}}</span><span class="week-short" :aria-label="w">{{shortWeekdays[i]}}</span></div>
    <template v-for="c in calendarGrid" :key="c.key">
     <span v-if="c.blank" class="day-blank" aria-hidden="true"></span>
     <button v-else type="button" class="calendar-day" :class="{selected:c.date===day,closed:!!c.closure&&!c.actualRecorded,scheduled:c.scheduled||c.actualRecorded,recorded:c.actualRecorded,partial:c.status==='partial',complete:c.status==='complete',unknown:c.status==='unknown'&&!c.historicalEvents&&!c.newReports,historical:!!c.historicalEvents}" :data-day="c.date" :aria-pressed="c.date===day" :aria-current="c.today?'date':undefined" :aria-label="f(c.date)+'، '+(c.actualRecorded?'تولید ثبت‌شده':c.closure||(c.scheduled?'روز کاری':'هدف تعیین نشده'))+'، '+statusText(c)" @click="selectedDay=c.date" @keydown.left="moveDay($event,1)" @keydown.right="moveDay($event,-1)" @keydown.up="moveDay($event,-7)" @keydown.down="moveDay($event,7)">
      <span class="day-top"><b>{{f(c.n)}}</b><small v-if="c.today">امروز</small></span>
      <span v-if="c.actualRecorded" class="day-state">تولید ثبت‌شده</span><span v-else-if="c.closure" class="day-state">{{c.official?'رسمی':c.company?'شرکت':'هفتگی'}}</span>
      <span v-else class="day-state">{{c.scheduled?'کاری':c.knownCalendar?'هدف تعیین نشده':'نامعلوم'}}</span>
      <span class="day-report"><i></i><span>{{statusText(c)}}</span></span>
      <small v-if="c.ordered?.baseline" class="day-models">{{c.ordered.total==null?"—":f(c.ordered.total)}} مدل هدف</small><small v-else-if="c.ordered?.closedMonth" class="day-models" aria-label="مدل‌های سفارش روز و تعداد مدل تولید ماه" :title="c.ordered.unmatched?f(c.ordered.unmatched)+' این کالا در تولید ثبت‌شده ماه دیده نمی‌شود.':'سفارش روز و تولید ماه جداگانه شمرده می‌شوند.'">{{c.ordered.known?f(c.ordered.count):"—"}} از {{c.ordered.total===null?"—":f(c.ordered.total)}} محصول</small><small v-else-if="c.ordered?.total" class="day-models" :aria-label="c.ordered.covered?'مدل‌های سفارش روز از برنامه کامل ماه':c.ordered.declared?'محصول دارای سفارش از تعداد اعلام‌شده کارگاه':'کالای دارای سفارش از فهرست کارگاه'">{{c.ordered.known?f(c.ordered.count):"—"}} از {{f(c.ordered.total)}} {{c.ordered.covered?'مدل برنامه':c.ordered.declared?'محصول':'مدل شناخته‌شده'}}</small>
     </button>
    </template>
   </div>
   <p v-if="publicSnapshot" class="calendar-hint public-calendar">آخرین سوابق عمومی تا {{f(publicSnapshot.asOf)}}؛ گزارش‌های جدید هنوز دریافت نشده‌اند.</p><p v-else-if="month<today.slice(0,7)&&timeline?.historical?.receiptsAsOf" class="calendar-hint">سوابق ثبت‌شده تا {{f(timeline.historical.receiptsAsOf)}}</p>
  </section>
  <SabaSelectedDayProduction v-if="!settingsMode&&day&&allowedShops?.length" :date="day" :shop="shop" :allowed-shops="allowedShops" @loaded="rememberActual"/>
  <section v-if="!settingsMode&&selectedCell?.closure&&!selectedCell?.actualRecorded" class="selected-day" aria-live="polite"><strong>تعطیل</strong></section>
  <section v-else-if="!settingsMode" class="selected-day" aria-live="polite">
   <div class="selected-head"><div><span>روز انتخابی</span><h3><bdi dir="ltr">{{f(day)}}</bdi> <small v-if="selectedCell?.closure">{{selectedCell.closure}}</small></h3></div><span class="selection-badge">{{selectedCell?.actualRecorded?'تولید ثبت‌شده':historicalDay?(selectedCell?.closure||'روز کاری'):selectedCell?.scheduled?'روز کاری':selectedCell?.closure||'هدف تعیین نشده'}}</span></div>
   <SabaHistoricalOrderEvidence v-if="!publicSnapshot&&day&&day<=today" :shop="shop" :month="month" :date="day"/><a v-if="!publicSnapshot&&day&&day<=today" :href="'/production/evidence?kind=receipt&workshop='+shop+'&date='+encodeURIComponent(day)">رسید و مصرف این روز</a><div class="selected-action"><a v-if="loaded&&!busy&&!error&&selectedCell?.knownCalendar&&!selectedCell?.closure" :href="'/production/workshop-report?workshop='+shop+'&date='+encodeURIComponent(day)" class="day-entry">ثبت گزارش تولید</a><p v-if="selectedCell?.closure&&!selectedCell?.actualRecorded">تعطیل · {{selectedCell.closure}}</p><p v-else-if="day===today&&(!loaded||busy||error||!selectedCell?.knownCalendar)">در حال بررسی روز کاری</p><p v-else-if="day!==today">ثبت گزارش واقعی فقط در روز کاری جاری</p></div>
   <p v-if="publicCutGoals.length" class="calendar-hint">هدف پیشنهادی برابر حداکثر ظرفیت تولید است.</p>
   <h4 class="cut-title">اهداف و ظرفیت روز</h4>
   <div class="daily-stage-cards">
    <article v-if="selectedRawCuts.length||publicCutGoals.length||(!historicalDay&&stageCapacity('cut').some(m=>m.minimum!==null))" class="daily-stage cut-stage">
     <h4>برش</h4>
     <div class="stage-capacity" title="میانگین نیمه پایین و بالای سوابق تولید پیش از این روز"><div v-if="!stageCapacity('cut').length" class="stage-metrics"><span>حداقل ظرفیت تولید <b>—</b></span><span>حداکثر ظرفیت تولید <b>—</b></span></div><div v-for="cap in stageCapacity('cut')" :key="cap.unit" class="stage-metrics"><span>حداقل ظرفیت تولید <b>{{displayedCapacity(cap.minimum)}} <small v-if="cap.minimum!==null">{{cap.unit}}</small></b></span><span>حداکثر ظرفیت تولید <b>{{displayedCapacity(cap.maximum)}} <small v-if="cap.maximum!==null">{{cap.unit}}</small></b></span></div></div>
     <template v-if="publicCutGoals.length"><div v-for="m in publicCutGoals" :key="m.unit" class="stage-metrics"><span>هدف پیشنهادی <b>{{selectedNumber(m.target.total)}} <small>{{m.unit}}</small></b></span><span v-if="!selectedRawCuts.some(r=>r.unit===m.unit)">تعداد ثبت‌شده <b>—</b></span></div></template><div v-else class="stage-metrics"><span>هدف روز <b>—</b></span><span v-if="!selectedRawCuts.length">تعداد ثبت‌شده <b>—</b></span></div>
     <div v-for="r in selectedRawCuts" :key="r.source+r.unit" class="stage-metrics raw-cut-note"><span class="known-actual">تعداد ثبت‌شده <b>{{f(r.quantity)}} {{r.unit}}</b><small>{{r.source}}</small></span></div>
     <p v-if="selectedRawCuts.length" class="calendar-hint">تعداد برش، تعداد ست کامل نیست.</p><p v-else class="calendar-hint">هنوز گزارش نداریم.</p>
     <div v-if="selectedRawCutRecords.length" class="cut-actual-list"><div v-for="(r,i) in selectedRawCutRecords" :key="i" class="stage-row"><span><strong>{{r.name||r.code}}</strong><small> {{r.code}}</small><small class="capacity-inline" title="میانگین دو نیمه ثبت روزهای کاری قبل از این تاریخ">{{capacityText(r)}}</small></span><strong>{{f(r.quantity)}} {{r.unit}}</strong></div></div>
    </article>
    <article v-for="card in selectedStageCards" :key="card.key" class="daily-stage"><h4>{{card.label}}</h4>
     <div class="stage-capacity" title="میانگین نیمه پایین و بالای سوابق تولید پیش از این روز"><div v-if="!stageCapacity(card.key).length" class="stage-metrics"><span>حداقل ظرفیت تولید <b>—</b></span><span>حداکثر ظرفیت تولید <b>—</b></span></div><div v-for="cap in stageCapacity(card.key)" :key="cap.unit" class="stage-metrics"><span>حداقل ظرفیت تولید <b>{{displayedCapacity(cap.minimum)}} <small v-if="cap.minimum!==null">{{cap.unit}}</small></b></span><span>حداکثر ظرفیت تولید <b>{{displayedCapacity(cap.maximum)}} <small v-if="cap.maximum!==null">{{cap.unit}}</small></b></span></div></div>
     <div v-if="!dayStageUnits(card).length" class="stage-metrics"><span>هدف روز <b>—</b></span><span>تعداد ثبت‌شده <b>ثبت نشده</b></span></div>
     <div v-for="unit in dayStageUnits(card)" :key="unit" class="stage-metrics"><span>{{card.targets.find(m=>m.unit===unit)?.provisional?'هدف پیشنهادی':'هدف روز'}} <b>{{historicalDay?"—":selectedNumber(card.targets.find(m=>m.unit===unit)?.target.total)}} <small v-if="!historicalDay&&card.targets.find(m=>m.unit===unit)?.target.total!=null">{{unit}}<template v-if="card.targets.find(m=>m.unit===unit)?.provisional"> · پیشنهادی</template></small></b></span><span :class="{'known-actual':recordedStageTotal(card,unit)!==null}">تعداد ثبت‌شده <b>{{recordedStageTotal(card,unit)===null?"—":f(recordedStageTotal(card,unit))}} <small v-if="recordedStageTotal(card,unit)!==null">{{unit}}</small></b></span></div>
     <div v-if="historicalDay&&!publicSnapshot" class="cut-actual-list"><div v-for="(r,i) in card.records" :key="i" class="stage-row"><span><strong>{{r.name||r.code}}</strong><small> {{r.code}}</small><small class="capacity-inline" title="میانگین دو نیمه ثبت روزهای کاری قبل از این تاریخ">{{capacityText(r)}}</small></span><strong>{{f(r.quantity)}} {{r.unit}}</strong></div></div><details v-else-if="!publicSnapshot&&(card.records.length||card.targets.length)"><summary>دیدن جزئیات</summary><div v-if="card.key!=='intermediate'&&allowLegacyForecast" class="cut-detail-list"><div v-for="r in visible.filter(x=>x.unit===card.unit)" :key="r.code" class="cut-sku"><span><strong>{{r.name}}</strong><small>{{r.code}}</small></span><span>هدف روز <b>{{selectedNumber(r.daily?.finish)}}</b></span><span>ثبت‌شده <b>{{selectedNumber(recordedStageTotal({...card,records:card.records.filter(x=>x.code===r.code)},r.unit))}}</b></span></div></div><div v-for="(r,i) in card.records" :key="i" class="stage-row"><span>{{r.name||r.code}} · {{r.code}}<small class="capacity-inline" title="میانگین دو نیمه ثبت روزهای کاری قبل از این تاریخ">{{capacityText(r)}}</small></span><small>{{r.source}}</small><strong>{{f(r.quantity)}} {{r.unit}}</strong></div><p v-if="card.key==='intermediate'&&!card.targets.some(m=>m.target.total!==null)">هدف این مرحله تعیین نشده است.</p></details>
    </article>
   </div>
  </section>
  <section v-if="!settingsMode&&activePeriod" class="monthly-overview" :aria-label="activePeriod.title">
   <div class="status-filters"><label class="scope-select"><span>وضعیت بر اساس</span><select v-model="statusScope" aria-label="وضعیت بر اساس"><option v-for="o in scopeOptions" :key="o.key" :value="o.key">{{o.label}}</option></select></label><label class="scope-select"><span>کارگاه</span><select v-model="statusShop" aria-label="فیلتر کارگاه"><option v-for="o in statusOptions" :key="o.key" :value="o.key">{{o.label}}</option></select></label></div>
   <p v-if="statusAlternate" class="calendar-hint">آمار بر اساس ثبت‌های موجود است. هدف و ظرفیت نامعلوم با خط تیره نمایش می‌یابد.</p><p v-if="statusBusy" role="status">در حال دریافت هدف کارگاه…</p><p v-if="statusFetchError" class="calendar-hint">هدف کارگاه دریافت نشد؛ گزارش‌های موجود همچنان نمایش داده می‌شوند.</p>
   <h3>{{activePeriod.title}}</h3><p v-if="!activePeriod.asOf" class="calendar-hint">هنوز گزارش نداریم.</p><p v-else-if="day>today" class="calendar-hint">گزارش‌ها تا امروز</p>
   <p v-if="!stageCards.length">هنوز گزارش نداریم.</p><div v-else class="stage-overview">
    <article v-for="card in stageCards" :key="card.stage"><h4>{{card.label}}</h4><p v-if="card.source" class="source-caption">{{card.source}}</p><div class="stage-capacity" title="میانگین دو نیمه مجموع تولید دوره‌های قبلی؛ پوشش ممکن است ناقص باشد"><h5>{{periodCapacityLabel}}</h5><div v-if="!periodCapacity(card.stage).length" class="stage-metrics"><span>حداقل ظرفیت تولید <b>—</b></span><span>حداکثر ظرفیت تولید <b>—</b></span></div><div v-for="cap in periodCapacity(card.stage)" :key="cap.unit" class="stage-metrics"><span>حداقل ظرفیت تولید <b>{{displayedCapacity(cap.minimum)}} <small v-if="cap.minimum!==null">{{cap.unit}}</small></b></span><span>حداکثر ظرفیت تولید <b>{{displayedCapacity(cap.maximum)}} <small v-if="cap.maximum!==null">{{cap.unit}}</small></b></span></div></div>
     <div v-if="!card.metrics.length" class="stage-metrics"><span>{{periodGoalLabel}} <b>—</b></span><span>{{periodActualLabel}} <b>—</b></span><span>باقی‌مانده <b>—</b></span></div>
     <div v-for="m in card.metrics" :key="m.unit" class="stage-metrics"><span>{{periodGoalLabel}} <b>{{selectedNumber(m.target.total)}} <small v-if="m.target.total!==null">{{m.unit}} <template v-if="m.provisional">· پیشنهادی</template><template v-if="!m.target.complete">· ناقص</template></small></b></span><span :class="{'known-actual':m.actual.total!==null}">{{periodActualLabel}} <b>{{selectedNumber(m.actual.total)}} <small v-if="m.actual.total!==null">{{m.unit}} <template v-if="!m.actual.complete">· ثبت‌های موجود</template></small></b></span><span>باقی‌مانده <b>{{selectedNumber(m.remaining)}} <small v-if="m.remaining!==null">{{m.unit}}</small></b></span></div>
     <details v-if="!publicSnapshot&&!statusAlternate&&(card.metrics.length||card.products?.length)"><summary>جزئیات</summary><div v-for="r in card.products" :key="r.code+'|'+r.unit" class="stage-row"><span><strong>{{r.name}}</strong><small> {{r.code}}</small><small class="capacity-inline" title="ظرفیت دوره بر اساس سوابق موجود">{{periodCapacityText(r,card.stage)}}</small></span><strong>{{f(r.quantity)}} {{r.unit}}</strong></div><div v-for="m in card.metrics" :key="m.unit" class="period-note">هدف سپری‌شده {{selectedNumber(m.targetElapsed.total)}} {{m.unit}} · {{aheadBehind(m.variance)}}<template v-if="!m.complete"> · گزارش کامل نیست</template></div>
      <template v-if="card.otherFinished?.length"><h5>سایر محصولات ساخته‌شده (جدا از ست)</h5><div v-for="m in card.otherFinished" :key="m.unit" class="period-note">هدف {{selectedNumber(m.target.total)}} {{m.unit}} · ثبت {{selectedNumber(m.actual.total)}} · باقی‌مانده {{selectedNumber(m.remaining)}}</div></template>
     </details>
    </article>
   </div>
   <details v-if="!publicSnapshot&&!statusAlternate" class="period-products"><summary>دیدن جزئیات کالاهای تولیدشده</summary><p v-if="!periodProducts.length">هنوز گزارش نداریم.</p><div v-for="r in periodProducts" :key="r.code+'|'+r.unit" class="period-product"><span><strong>{{r.name}}</strong><small>{{r.code}} · {{r.sources.join(' / ')}}</small></span><span>{{periodGoalLabel}} <b>{{r.targetKnown?f(r.target):'هدف تعیین نشده'}} <small v-if="r.targetKnown">{{r.unit}}<template v-if="r.provisional"> · پیشنهادی</template></small></b></span><span>تولید تا روز انتخابی <b>{{f(r.actual)}} {{r.unit}}</b></span><span>باقی‌مانده <b>{{selectedNumber(r.remaining)}}</b></span></div></details>
   <p v-if="!activePeriod.asOf" class="calendar-hint">این بازه هنوز شروع نشده است.</p>
  </section>
  <SabaProductionTimeline v-if="!settingsMode&&!publicSnapshot&&!selectedCell?.closure" :timeline="timeline" :month="month" :shop="shop" :day="day" :busy="timelineBusy" :error="timelineError"/>
  <NuxtLink v-if="!settingsMode&&!publicSnapshot&&day&&allowedShops?.length&&productionScope.manager&&productionScope.staffReadOnly!==true" :to="{path:'/production/targets',query:{workshop:shop,month,date:day}}" class="calendar-target-link">مشاهده و ثبت اهداف در صفحه اهداف</NuxtLink>
  <SabaScopedProductTargets :month="month" :shop="shop" :day="day" :target-assignments="targetAssignments" :target-assignment-revision="targetAssignmentRevision" @baseline="scopedBaseline=$event"/>
  <SabaForecastPlan v-if="allowLegacyForecast&&!publicSnapshot&&loaded&&!error" :historical="historicalDay" :month="month" :shop="shop" :day="day" :history="history" :receipt-history="receiptHistory" :goods="items.filter(g=>!manualTargets.some(t=>t.code===String(g.code)&&t.unit===g.basis))" :closed="plan.closed"/>
  <SabaCommercialPlan v-if="!publicSnapshot&&(settingsMode||!selectedCell?.closure)" :month="month" :shop="shop" :day="day" :settings-mode="settingsMode" :actual-rows="timeline?.productionReports?.rows??[]"/>
  <div v-if="!settingsMode" class="kpis">
   <article><span>روز کاری</span><strong>{{report.calendar.known?f(report.calendar.all.length):'نامعلوم'}}</strong></article>
   <article><span>روزهای کاری هر دهه</span><strong class="decade-workdays"><template v-if="report.calendar.known"><span>دهه اول: {{f(decadeDays[0])}} روز کاری</span><span>دهه دوم: {{f(decadeDays[1])}} روز کاری</span><span>دهه سوم: {{f(decadeDays[2])}} روز کاری</span></template><template v-else>نامعلوم</template></strong></article>
   <article><span>تعداد محصولات تولیدی</span><strong>{{selectedNumber(producedModelCount)}} <small v-if="producedModelCount!==null">مدل</small></strong></article>
  </div>
  <p v-if="report.calendar.reason" class="warning" role="alert">{{report.calendar.reason}}</p>
  <p v-if="error" class="warning" role="alert">{{error}}</p>
  <p v-else-if="!publicSnapshot&&loaded&&!history.length" class="warning">سفارش قبلی ثبت نشده است.</p>
  <details v-else-if="!publicSnapshot&&loaded" class="status"><summary>سابقه سفارش {{f(historySkuCount)}} کالا</summary>{{historyMonths.map(f).join('، ')}}</details>
  <details v-if="visible.length&&!readOnly&&(settingsMode||allowLegacyForecast)" class="results" :open="settingsMode"><summary>جزئیات برنامه تولید</summary>
   <div class="datebar" id="day-product-detail"><h3>جزئیات روز</h3><label>تاریخ انتخابی<select v-model="selectedDay"><option v-for="d in dates" :key="d" :value="d">{{f(d)}}</option></select></label></div>
   <p v-if="!report.calendar.days.includes(day)" class="warning">هدف روز تعیین نشده.</p>
   <p>عدد و ست جدا حساب می‌شوند.</p>
   <details v-for="r in visible" :key="r.code" class="product">
    <summary class="product-summary"><span><strong>{{r.name}}</strong><small>{{r.code}} | {{r.unit}}</small></span><span class="product-preview"><small>هدف روز {{f(r.daily?.finish)}}</small><b>واقعی {{f(dayActual(r))}}</b></span></summary>
    <header><b class="badge">{{r.demand.source}}</b></header>
    <div class="mini"><div><span>هدف باقیمانده ماه</span><strong>{{f(r.demand.target)}}</strong></div><div v-if="!readOnly"><span>برش آماده موردنیاز</span><strong>{{f(r.cut)}}</strong></div><div><span>ذخیره ماه آینده</span><strong>{{f(r.buffer.carry)}}</strong></div><div><span>سقف ظرفیت نهایی</span><strong>{{f(r.finishCapacity)}}</strong></div></div>
    <p v-if="r.demand.reason" class="warning">{{r.demand.reason}}</p>
    <p v-if="r.finishShortfall>0||r.cutShortfall>0" class="warning">کسری ظرفیت نهایی {{f(r.finishShortfall)}} · برش {{f(r.cutShortfall)}}</p>
    <p v-else-if="!r.readyForReview" class="warning">آزادسازی سفارش قطعی نیست؛ تقاضا، موجودی آزاد، ذخیره و ظرفیت تخصیص‌یافته را بررسی کنید.</p>
    <p v-if="r.firstCutShortage" class="warning">کمبود برش آماده برای هدف نهایی از {{f(r.firstCutShortage.date)}}: {{f(r.firstCutShortage.qty)}} {{r.unit}}. زمان برش را جلوتر بیاورید یا هدف را بازبینی کنید.</p>
    <div class="periods"><div v-for="d in r.decade" :key="d.decade"><span>دهه {{f(d.decade)}} ({{f(d.days)}} روز)</span><b>نهایی {{f(d.finish)}}</b><small>برش {{f(d.cut)}}</small></div></div>
    <div class="daystrip">
     <div><span>هدف نهایی روز</span><b>{{f(r.daily?.finish)}}</b><span>واقعی {{f(dayActual(r))}}</span><small>{{actualReport(r.row,day).length?actualReport(r.row,day)[0].source:'پیش‌نویس سرپرست یا ثبت‌نشده'}}</small></div>
     <div v-if="!readOnly"><span>هدف برش آماده روز</span><b>{{f(r.daily?.cut)}}</b><span>واقعی {{f(quantity(r.row.actual?.[day]?.cut))}}</span><small>برش آماده برای برنامه داخلی</small></div>
     <div><span>پیشرفت ماه</span><b>{{r.progress.percent===null?'ثبت نشده':f(r.progress.percent)+'٪'}}</b><progress v-if="r.progress.percent!==null" :value="Math.min(100,r.progress.percent)" max="100"></progress><small>{{r.progress.complete?'کامل تا روز بررسی':'ثبت‌های موجود؛ روزهای بدون گزارش نامعلوم'}}</small></div>
    </div>
    <div class="progressgrid">
     <p>تا روز بررسی: هدف {{f(r.progress.target)}}، واقعی ثبت‌شده {{f(r.progress.actual)}}، اختلاف {{f(r.progress.variance)}}</p>
     <p>دهه جاری: هدف سپری‌شده {{f(r.progress.decadeTarget)}}، واقعی {{f(r.progress.decadeActual)}}، اختلاف {{f(r.progress.decadeVariance)}}</p>
     <p>نرخ واقعی روزهای کامل {{f(r.progress.currentRate)}}؛ لازم تا پایان {{f(r.progress.remainingRate)}} در روز؛ تغییر لازم {{r.progress.requiredIncrease===null?'نامعلوم':f(r.progress.requiredIncrease)+'٪'}}</p>
    </div>
    <details v-if="!readOnly">
     <summary>ثبت/اصلاح واقعی روز انتخابی در پیش‌نویس</summary>
     <p>ثبت سایت تغییر نمی‌کند؛ ۰ فقط وقتی کار انجام نشده و شمارش تأیید شده است.</p>
     <div class="line"><label>برش آماده واقعی<input inputmode="numeric" :disabled="day>today" :value="r.row.actual?.[day]?.cut??''" @input="setActual(r.row,'cut',$event.target.value)"></label><label>نهایی واقعی (سرپرست)<input inputmode="numeric" :disabled="day>today||actualReport(r.row,day).length>0" :value="actualReport(r.row,day).length?actualReport(r.row,day).reduce((s,a)=>s+a.quantity,0):r.row.actual?.[day]?.finish??''" @input="setActual(r.row,'finish',$event.target.value)"></label></div>
     <label v-if="!actualReport(r.row,day).length"><input type="checkbox" :checked="r.row.actual?.[day]?.finishVerified===true" :disabled="day>today||quantity(r.row.actual?.[day]?.finish)===null" @change="confirmFinish(r.row,$event.target.checked)">شمارش نهایی سرپرست برای این روز تأیید شد؛ در پیشرفت محلی لحاظ شود.</label>
    </details>
    <details v-if="!readOnly">
     <summary>سفارش‌، ذخیره برش و ظرفیت این کالا</summary>
     <p v-if="r.demand.prior">برآورد سفارش {{f(r.demand.prior.raw)}}؛ {{r.demand.prior.source}}<template v-if="r.demand.prior.monthCount"> ({{r.demand.prior.months.map(f).join('، ')}})</template><template v-if="r.demand.prior.records">، {{f(r.demand.prior.records)}} سفارش؛ تا {{f(r.demand.prior.asOf)}}</template></p>
     <div v-else class="line"><label>برآورد سفارش تولید (مستند)<input v-model="r.row.priorManual" inputmode="numeric"></label><label>منبع سند / دوره<input v-model="r.row.priorSource" maxlength="160"></label></div>
     <label><input type="checkbox" v-model="r.row.submitted" @change="plan.allocationsConfirmed=false">بازرگانی هر دو مقدار را اعلام و تأیید کرده است</label>
     <div class="grid"><label v-for="[key,title] in rowFields" :key="key">{{title}}<input v-model="r.row[key]" inputmode="numeric" @input="r.row.capacityConfirmed=false;plan.allocationsConfirmed=false"></label></div>
     <p>حداقل پیشنهادی {{f(r.buffer.suggestionMin)}}؛ حداکثر پیشنهادی {{f(r.buffer.suggestionMax)}}. {{r.buffer.reason}}</p>
     <p v-if="r.range?.monthCount">حداقل پیشنهادی {{f(r.range.minimum)}}؛ حداکثر برآوردی {{f(r.range.maximum)}} {{r.unit}} · {{f(r.range.monthCount)}} ماه دارای رسید تولید مرتبط، میانگین {{f(r.range.dailyMean)}} در روز کاری. اختلاف تقاضا تا سقف برآوردی {{f(r.forecastGap)}}. برآورد هر کالا مستقل است و ظرفیت مشترک یا تأمین مواد را تضمین نمی‌کند.</p>
     <p v-if="observed(r.row)">میانگین تولید نهایی ثبت‌شده {{observed(r.row).source}}: {{f(observed(r.row).mean)}} در {{f(observed(r.row).days)}} روز دارای گزارش. برآورد اولیه، ظرفیت تأییدشده نیست.</p>
     <label><input type="checkbox" v-model="r.row.capacityConfirmed">ظرفیت برش و نهایی این کالا در سهم منابع واقعی/برآورد سرپرست تأیید شد</label>
     <button type="button" class="secondary" @click="remove(r.row)">حذف مدل از پیش‌نویس</button>
    </details>
   </details>
  </details>
  <details v-if="!readOnly" class="settings" :open="settingsMode">
   <summary>تنظیمات برنامه</summary>
   <label>روز شروع برنامه (گذشته به‌عنوان کار انجام‌شده فرض نمی‌شود)<select v-model="plan.from" @change="changeStart"><option v-for="d in dates" :value="d" :key="d">{{f(d)}}</option></select></label>
   <p>تعطیلی رسمی و پنجشنبه و جمعه خودکار حذف می‌شود. فقط تعطیلی مازاد شرکت در اینجا اضافه شود.</p>
   <div class="line"><label>شماره روز تعطیل اضافی<input v-model="closure" inputmode="numeric" placeholder="مثلاً ۱۶"></label><button type="button" @click="closeDay">افزودن تعطیلی</button></div>
   <div class="line"><button v-for="d in plan.closed" :key="d" type="button" class="secondary" @click="reopenDay(d)">{{f(d)}} ×</button></div>
  </details>
  <details v-if="!readOnly" class="add-box" :open="settingsMode">
   <summary>تنظیم کالا، سفارش و ظرفیت (اختیاری)</summary>
   <p>اگر بازرگانی اعلام نکرده، برنامه موقت از میانگین سفارش‌های موجود در سه ماه قبل با روزهای کاری ماه تهیه می‌شود. در صورت اعلام سفارش صفر، هر دو مقدار را صفر ثبت کنید.</p>
   <div class="line"><SabaSearchCombobox :id="productPickerId" :query="search" :selected-code="String(pick||'')" :selected-name="items.find(g=>String(g.code)===String(pick))?.name||''" :options="options.map(g=>({code:String(g.code),name:g.name,unit:g.basis}))" label="انتخاب کالا" placeholder="نام، کد یا مدل کالا" @query="search=$event" @select="g=>{pick=g.code;search=''}" @clear="pick=''"/><button type="button" :disabled="!pick" @click="add(pick)">افزودن</button><button type="button" class="secondary" :disabled="!history.length||!allowLegacyForecast" @click="addHistory">انتخاب کالاهای دارای سفارش قبلی</button></div>
   <label class="shared"><input type="checkbox" v-model="plan.allocationsConfirmed">تخصیص منابع مشترک بین این کالاها را تأیید کردم؛ نرخ‌های هر کالا ظرفیت مستقل کل کارگاه نیستند.</label>
  </details>
  <details v-if="!settingsMode&&(unplanned.length||componentItems.length)" class="unplanned"><summary>کالاهای بدون برنامه ({{f(unplanned.length)}})</summary><div v-for="g in unplanned" :key="g.code" class="unplanned-row"><span>{{g.name}} · {{g.code}}</span><span>{{g.basis}} · هدف تعیین نشده</span></div><template v-if="componentItems.length"><h4>اجزای برش و ست (جدا از محصول نهایی)</h4><div v-for="g in componentItems" :key="g.code" class="unplanned-row"><span>{{g.name}} · {{g.code}}</span><span>جزء ست · در جمع نهایی مستقل محاسبه نمی‌شود</span></div></template></details>
  <footer v-if="!settingsMode" class="export-panel"><div><h3>دریافت برنامه تولید</h3><p v-if="explicitBaseline">اهداف پایه ذخیره‌شده و سوابق تولید؛ سفارش‌های ویژه جداگانه‌اند.</p><p v-else-if="publicSnapshot">هدف پیشنهادی، ظرفیت و تولید ثبت‌شده؛ فقط روزهای کاری.</p><p v-else>هدف‌ها، تولید ثبت‌شده، مانده روز، دهه و ماه با تفکیک عدد و ست.</p></div><div class="export-actions"><button type="button" @click="exportExcel" :disabled="exportBusy||!exportAvailable">دانلود Excel</button><button type="button" class="secondary" @click="exportPDF" :disabled="exportBusy||!exportAvailable">چاپ / ذخیره PDF</button></div><p v-if="exportNote" role="status">{{exportNote}}</p></footer>
 </section>
</template>
<style scoped>
.order-plan{color:#173b43;font:inherit;line-height:1.75}.hero{background:linear-gradient(125deg,#113e4a,#08716b);color:white;border-radius:20px;padding:20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.hero h2,.hero p{margin:0}.hero p{font-size:.9em;color:#d4ede9}.report-links{margin-top:12px}.report-links a{padding:10px 12px;border-radius:9px;background:#13675e;color:white;min-height:44px;text-decoration:none}.report-links a:last-child{background:#e1eeec;color:#174e4a}.kpis,.mini,.periods,.daystrip,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px}.kpis{margin:14px 0}.kpis article,.mini>div,.periods>div,.daystrip>div{background:#eef7f6;border:1px solid #d6e8e5;border-radius:12px;padding:10px;display:flex;flex-direction:column;min-width:0}.kpis strong,.mini strong,.daystrip b{font-size:1.3rem;color:#12534e}.kpis span,.mini span,.daystrip span{font-size:.88rem}.warning{background:#fff3dc;color:#82500c;padding:8px 10px;border-radius:8px}.status{background:#e5f4ed;color:#145344;padding:8px}.settings,.add-box,.stage-details,.product{padding:14px;border:1px solid #d6e5e3;border-radius:16px;background:#fff;margin:14px 0}.line{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.line label{flex:1 1 190px}.line button{flex:0 1 auto}.datebar,.product header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.datebar label{min-width:165px}.product header h3{margin:0}.badge{background:#e4eeff;color:#254d79;font-size:.85em;border-radius:20px;padding:5px 10px}.periods,.daystrip{margin-top:10px}.periods>div{background:#f0f3f8}.progressgrid{display:grid;gap:5px;margin:12px 0}.progressgrid p{margin:0;background:#f8fafb;padding:6px;border-radius:6px}.stage-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;border-bottom:1px solid #dde7e7;flex-wrap:wrap}.stage-row small{color:#50696c}.shared{display:flex;gap:8px;padding:8px 12px;background:#f5f7fb;border-radius:12px}.order-plan label{display:block;font-size:.9em}.order-plan input:not([type=checkbox]),.order-plan select{box-sizing:border-box;display:block;width:100%;min-width:0;min-height:44px;border:1px solid #adc7c4;border-radius:9px;padding:8px;font:inherit;font-size:16px;background:white}.order-plan button{font:inherit;border:0;border-radius:9px;background:#13675e;color:white;min-height:44px;padding:8px 12px;cursor:pointer}.order-plan button:disabled{opacity:.55}.order-plan .secondary{background:#e1eeec;color:#174e4a}.order-plan details{border-top:1px solid #e0eceb;padding-top:8px;margin-top:8px}.order-plan summary{cursor:pointer;font-weight:700;color:#11635b}.order-plan progress{width:100%;accent-color:#08716b}.order-plan p{margin:8px 0}.product h3{font-size:1.05rem}@media(max-width:500px){.hero,.product,.settings,.add-box{padding:11px}.kpis{grid-template-columns:1fr 1fr}.line>*{flex:1 1 100%!important}.mini,.daystrip,.periods{grid-template-columns:1fr 1fr}.product header{align-items:flex-start}}@media print{.order-plan button,.order-plan details,.add-box,.datebar label,.shared{display:none!important}.hero{color:#173b43;background:white}.hero p{color:#173b43}.product{break-inside:avoid}}

.calendar-panel{margin:18px 0;padding:clamp(10px,2.4vw,25px);border:1px solid #cfe4e2;background:linear-gradient(180deg,#fff,#f8fbfb);border-radius:24px;box-shadow:0 12px 35px #0f494710}.calendar-head,.selected-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.calendar-head p,.calendar-head h3,.selected-head h3{margin:0}.calendar-head h3{font-size:clamp(1.45rem,3vw,2.2rem);font-weight:900;color:#164b4d}.calendar-head p,.selected-head span{font-size:.84rem;color:#547573}.calendar-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:.73rem;color:#486b68}.calendar-legend span{display:flex;align-items:center;gap:4px}.calendar-legend i,.day-report i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#a5bcbc;flex-shrink:0}.calendar-legend .legend-work{background:#08716b}.calendar-legend .legend-off{background:#bd5555}.calendar-legend .legend-report{background:#169976}.calendar-legend .legend-unknown{background:#d59c37}.calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px;direction:rtl}.weekday{text-align:center;font-size:.8rem;font-weight:700;color:#5a7774;padding:5px 0}.week-short{display:none}.day-blank{background:repeating-linear-gradient(45deg,#f7f9fa,#f7f9fa 5px,#f2f6f6 5px,#f2f6f6 6px);border-radius:13px;min-height:110px}.order-plan .calendar-day{min-width:0;min-height:110px;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;text-align:right;gap:3px;padding:8px;background:#fff;color:#254d4d;border:1px solid #d5e6e3;border-radius:13px;box-sizing:border-box;box-shadow:0 2px 6px #164e4a0a;transition:border-color .15s,background .15s}.order-plan .calendar-day:hover,.order-plan .calendar-day:focus-visible{outline:2px solid #08716b;outline-offset:1px}.order-plan .calendar-day.scheduled{border-top:3px solid #62a8a2}.order-plan .calendar-day.closed{background:#fff4f3;border-color:#efcfc9;color:#9c4b42}.order-plan .calendar-day.selected{background:#126c66;border-color:#126c66;color:white;box-shadow:0 4px 14px #126c6640}.order-plan .calendar-day.selected .day-report,.order-plan .calendar-day.selected .day-state,.order-plan .calendar-day.selected small{color:#e2faf7}.day-top{display:flex;align-items:center;justify-content:space-between;gap:3px}.day-top b{font-size:1.35rem;line-height:1.3}.day-top small{font-size:.66rem;font-weight:700;color:#177166}.day-state,.day-report,.day-models{font-size:.69rem;color:#53716e;line-height:1.35}.closed .day-state{color:#a44940}.day-report{display:flex;align-items:center;gap:4px}.complete .day-report i{background:#1d9e73}.partial .day-report i{background:#369ac3}.unknown .day-report i{background:#d59c37}.calendar-hint{color:#607b78;font-size:.78rem;margin:10px 0 0!important}.selected-day{background:linear-gradient(120deg,#f1f8f6,#fff);border:1px solid #cde2df;border-radius:19px;padding:15px;margin-bottom:20px}.selected-head h3{font-size:1.35rem;color:#16514d}.selected-head h3 small{font-size:.75rem;color:#a44c41;margin-inline-start:5px}.selected-head .selection-badge{background:#d8eae5;color:#165b53;padding:6px 12px;border-radius:20px}.metric-row{display:grid;grid-template-columns:78px repeat(2,minmax(0,1fr));gap:8px;margin:9px 0}.unit-label{font-weight:800;align-self:center;text-align:center}.metric-card{min-width:0;display:grid;gap:3px;background:#fff;border:1px solid #e0ebe9;border-radius:12px;padding:9px}.metric-card span{font-size:.72rem;color:#526c69}.metric-card b{font-size:1rem;color:#16514d;overflow-wrap:anywhere}.metric-card.actual{background:#e8f7ed}.metric-card.remaining{background:#fff7e0}.detail-jump{display:inline-block;padding:8px 0;min-height:44px;color:#116a61;font-weight:700;text-decoration:none}.calendar-head h3{font-size:1.75rem}.report-links a:last-child{background:#13675e;color:white}
@media(max-width:600px){.calendar-panel{padding:9px;border-radius:17px}.calendar-grid{gap:3px}.week-long{display:none}.week-short{display:inline}.order-plan .calendar-day,.day-blank{min-height:69px;border-radius:8px;padding:4px;gap:1px}.day-top{flex-wrap:wrap}.day-top b{font-size:1.05rem}.day-top small{font-size:.54rem}.day-state,.day-models{font-size:.56rem}.day-report{justify-content:center}.day-report span{display:none}.day-report i{width:7px;height:7px}.calendar-legend{gap:5px;font-size:.65rem}.metric-row{grid-template-columns:repeat(2,minmax(0,1fr))}.unit-label{grid-column:1/-1;text-align:right}.metric-card{padding:7px}.selected-day{padding:10px}}
@media print{.calendar-panel{break-inside:avoid}.order-plan .calendar-day{color:#111!important;background:white!important;display:flex!important}.detail-jump{display:none}}

.day-qty{font-size:.64rem;line-height:1.35;color:#436c67;overflow-wrap:anywhere;border-top:1px solid #e1ece9;padding-top:3px}.calendar-day.selected .day-qty{color:#def6f3;border-color:#76a9a2}.calendar-day.selected .day-top b{color:white}.metric-card progress{height:6px;margin:2px 0}.order-plan .calendar-day{min-height:120px}@media(max-width:600px){.day-qty{display:none}.order-plan .calendar-day{min-height:69px}}

.order-plan .product-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:4px;line-height:1.55}.product-summary>span{display:grid;min-width:0}.product-summary small{font-weight:500;color:#50706c;font-size:.73rem}.product-summary .product-preview{flex-shrink:0;text-align:left;background:#edf6f3;padding:6px 9px;border-radius:10px;font-size:.9rem}.product-summary strong{font-size:.92rem}.product>header{margin-top:8px}.order-plan details.add-box>summary{padding:5px}.order-plan details.add-box:not([open]){background:#f8fbfa}@media(max-width:480px){.product-summary{gap:6px!important}.product-summary .product-preview{padding:4px;max-width:38%;overflow-wrap:anywhere}}

.monthly-overview{padding:12px 15px;border:1px solid #d5e7e3;border-radius:16px;background:#fff;margin:12px 0}.monthly-overview h3{margin:0 0 7px;font-size:1.04rem;color:#255c55}.month-line{display:grid;grid-template-columns:35px repeat(3,minmax(0,1fr));gap:7px;align-items:center;margin:5px 0}.month-line>span{padding:7px;background:#f1f7f5;border-radius:7px;font-size:.81rem}.month-line small{color:#946319}@media(max-width:600px){.month-line{grid-template-columns:repeat(2,minmax(0,1fr))}.month-line>b{grid-column:1/-1}}

.selected-action{margin:8px 0 12px}.selected-action p{font-size:.77rem;color:#607874}.day-entry{display:inline-flex;align-items:center;min-height:44px;background:#126c66;color:white;padding:8px 14px;border-radius:10px;font-weight:700;text-decoration:none}.export-panel{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid #cfe4df;background:#f0f8f5;border-radius:18px;padding:14px;margin:18px 0}.export-panel h3,.export-panel p{margin:0}.export-panel p{font-size:.8rem;color:#53716c}.export-actions{display:flex;gap:8px;flex-wrap:wrap}.export-actions button{min-height:44px}.metric-card small{font-size:.7rem;color:#805b09}@media(max-width:500px){.export-actions{width:100%}.export-actions button{flex:1}.day-entry{justify-content:center;width:100%;box-sizing:border-box}}

.stage-report-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.stage-report-head h3{margin:0}.stage-report-head button{min-height:44px}@media(max-width:500px){.stage-report-head button{width:100%}}

.cut-title{font-size:1.13rem;margin:10px 0 5px;color:#17574e}.cut-unit{border:1px solid #d5e7e2;background:#fff;border-radius:12px;padding:8px;margin:9px 0}.cut-unit .metric-row{margin:0}.cut-day-detail{margin:7px 0 0!important;padding-top:5px!important}.cut-day-detail summary{font-size:.87rem}.cut-sku{display:grid;grid-template-columns: minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:8px;border-bottom:1px solid #dcebe6;padding:7px 3px;align-items:center;font-size:.81rem}.cut-sku>span{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}.cut-sku small{color:#607773;font-size:.7rem}.cut-sku b{font-size:1rem;color:#17574e}.results{background:#f8fbfa;border-radius:14px;padding:10px}.results>summary{padding:5px}

.manager-save{padding:14px;background:#eaf6f0;border:1px solid #cde2d6;border-radius:16px;margin:12px 0}.manager-save h3{margin:0}.manager-save .line{margin:8px 0}.unplanned{padding:12px;background:#f8fbfa;border-radius:14px;margin:12px 0;border:1px solid #d5e7e2}.unplanned-row{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #e1ebe8;font-size:.83rem}.unplanned-row span:last-child{color:#607773;flex-shrink:0}@media(max-width:500px){.unplanned-row{display:grid}.unplanned-row span:last-child{font-size:.77rem}}

.manager-mode{display:flex;flex-direction:column}.manager-mode>.manager-save{order:-3}.manager-mode>.settings{order:-2}.manager-mode>.add-box{order:-1}.manager-mode .manager-save{position:sticky;top:8px;z-index:2}

.stage-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.stage-overview article{background:#f5faf8;border:1px solid #d5e7e2;border-radius:14px;padding:12px;min-width:0}.stage-overview h4{margin:0;color:#165c52;font-size:1.04rem}.source-caption{font-size:.72rem;color:#64817b}.stage-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:6px 0}.stage-metrics>span{display:grid;gap:3px;background:white;border-radius:9px;padding:7px;font-size:.73rem;color:#597770}.stage-metrics b{font-size:1.12rem;color:#175d53;overflow-wrap:anywhere}.stage-metrics small{font-size:.68rem;font-weight:600}.period-note{font-size:.76rem;color:#607874;padding:4px}.monthly-overview h3 small{font-size:.75rem;color:#617e76}.historical .day-report i{background:#3c77a4}@media(max-width:600px){.stage-overview{grid-template-columns:1fr}.stage-overview article{padding:9px}}

.scope-select{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}.scope-select>span{font-size:.9rem;font-weight:700;color:#205d54}.scope-options{display:flex;flex-wrap:wrap;gap:4px;background:#e8f4ef;padding:4px;border-radius:12px}.order-plan .scope-options button{background:transparent;color:#24655b;min-height:44px;padding:5px 12px}.order-plan .scope-options button.active{background:#176b61;color:white}.stage-overview h5{margin:5px 0;color:#436d66}@media(max-width:900px){.stage-overview{grid-template-columns:1fr}.scope-options{width:100%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.order-plan .scope-options button{padding:5px;font-size:.81rem}}

.order-plan label.scope-select{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}.scope-select select{width:auto;min-width:145px;max-width:220px;border-radius:10px;font-weight:700;background:white}

.raw-cut-note{display:grid;gap:7px;margin:12px 0}.raw-cut-note>div{display:grid;grid-template-columns:1fr auto;gap:4px;padding:8px 10px;background:#eef5fb;border:1px solid #d5e5f1;border-radius:10px;font-size:.81rem}.raw-cut-note strong{color:#2e628c;font-size:1.04rem}.raw-cut-note small{grid-column:1/-1;color:#536f81;font-size:.74rem}

.daily-stage-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.daily-stage{background:#fff;border:1px solid #d5e7e2;border-radius:12px;padding:9px;min-width:0}.daily-stage h4{margin:0 0 6px;color:#17574e}.daily-stage .stage-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}@media(max-width:900px){.daily-stage-cards{grid-template-columns:1fr}}

.period-products{margin-top:12px!important}.period-product{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:center;padding:8px 4px;border-bottom:1px solid #e1ece8;font-size:.79rem}.period-product>span{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}.period-product small{font-size:.68rem;color:#64817b}.period-product b{color:#175d53}@media(max-width:600px){.period-product{grid-template-columns:repeat(2,minmax(0,1fr))}.period-product>span:first-child{grid-column:1/-1}}

.calendar-head>div{min-width:0}.calendar-date{display:inline-flex;align-items:center;gap:6px;color:#527773;font-size:.79rem;max-width:100%;flex-wrap:wrap}.calendar-date bdi,.selected-head h3 bdi{direction:ltr;unicode-bidi:isolate;white-space:nowrap}.decade-workdays{display:grid;gap:3px;font-size:.86rem!important}.decade-workdays span{font-size:.79rem!important;color:#215c55}@media(max-width:600px){.calendar-head h3{font-size:1.35rem}.calendar-date{font-size:.73rem}.calendar-head{align-items:flex-start}.calendar-grid{grid-template-columns:repeat(7,minmax(0,1fr))}}
@media(max-width:600px){.calendar-panel{margin-inline:-6px;padding:5px;box-sizing:border-box;min-width:0}.calendar-grid{gap:2px}.order-plan .calendar-day{padding:3px;overflow-wrap:anywhere;min-width:0}.day-models{font-size:.6rem;line-height:1.35;overflow-wrap:anywhere}}

/* Production calendar green accents; red remains reserved for closures and errors. */
.order-plan:not(.manager-mode){--prod-accent:#166b54;--prod-accent-dark:#125440;--prod-warm:#f2faf6;--prod-border:#c9e6d7}
.order-plan:not(.manager-mode) .hero{background:linear-gradient(125deg,#17424a,#17695f 65%,#166b54)}
.order-plan:not(.manager-mode) .calendar-head h3,.order-plan:not(.manager-mode) .selected-head h3{color:var(--prod-accent-dark)}
.order-plan:not(.manager-mode) .calendar-day.selected{background:var(--prod-accent);border-color:var(--prod-accent);box-shadow:0 4px 14px #166b5433}
.order-plan:not(.manager-mode) .calendar-day.selected .day-report,.order-plan:not(.manager-mode) .calendar-day.selected .day-state,.order-plan:not(.manager-mode) .calendar-day.selected small{color:#f0fff6}
.order-plan:not(.manager-mode) .calendar-day:focus-visible{outline:2px solid var(--prod-accent);outline-offset:1px}
.order-plan:not(.manager-mode) .selected-day{background:linear-gradient(120deg,var(--prod-warm),#fff);border-color:var(--prod-border)}
.order-plan:not(.manager-mode) .daily-stage,.order-plan:not(.manager-mode) .stage-overview article{border-color:var(--prod-border);border-top:3px solid #69ad94}
.order-plan:not(.manager-mode) .daily-stage h4,.order-plan:not(.manager-mode) .stage-overview article h4{color:var(--prod-accent-dark)}
.order-plan:not(.manager-mode) .day-entry,.order-plan:not(.manager-mode) .export-actions button:not(.secondary){background:var(--prod-accent);color:#fff}
.order-plan:not(.manager-mode) .day-entry:hover,.order-plan:not(.manager-mode) .export-actions button:not(.secondary):hover{background:var(--prod-accent-dark)}
.order-plan:not(.manager-mode) .day-entry:focus-visible,.order-plan:not(.manager-mode) .export-actions button:focus-visible{outline:3px solid var(--prod-accent);outline-offset:2px}

.capacity-inline{display:block;color:#50706c;font-size:.73rem;line-height:1.55;overflow-wrap:anywhere}

.stage-capacity .stage-metrics>span{background:#f1f7f5;border:1px solid #cfe4dc}.stage-capacity .stage-metrics b{color:#125440}.stage-capacity .stage-metrics small{font-size:.67rem;color:#4d7064}

.stage-metrics>span.known-actual,.raw-cut-note>span.known-actual{background:#e5f4e9;border:1px solid #cde7d3;color:#235d43}.known-actual b{color:#17643e!important}

.order-plan:not(.manager-mode) .calendar-day.closed.selected{background:#fff0ee;border-color:#a64747;color:#833d3d;outline:2px solid #a64747}.order-plan:not(.manager-mode) .calendar-day.closed.selected .day-state,.order-plan:not(.manager-mode) .calendar-day.closed.selected .day-report,.order-plan:not(.manager-mode) .calendar-day.closed.selected small,.order-plan:not(.manager-mode) .calendar-day.closed.selected .day-top b{color:#833d3d}

/* Calendar tile readability, without changing layout or semantic colors. */
.order-plan:not(.manager-mode) .calendar-day{font-weight:600}
.order-plan:not(.manager-mode) .calendar-day .day-top b{font-weight:800}
.order-plan:not(.manager-mode) .calendar-day .day-state,.order-plan:not(.manager-mode) .calendar-day .day-report,.order-plan:not(.manager-mode) .calendar-day .day-models{font-weight:700;color:#315d4d}
.order-plan:not(.manager-mode) .calendar-day:hover:not(.selected):not(.closed){background:#e8f5ed;color:#174c3d}
.order-plan:not(.manager-mode) .calendar-day.selected:not(.closed),.order-plan:not(.manager-mode) .calendar-day.selected:not(.closed) .day-top b,.order-plan:not(.manager-mode) .calendar-day.selected:not(.closed) .day-state,.order-plan:not(.manager-mode) .calendar-day.selected:not(.closed) .day-report,.order-plan:not(.manager-mode) .calendar-day.selected:not(.closed) small{color:#fff}
.order-plan:not(.manager-mode) .calendar-day.closed .day-state,.order-plan:not(.manager-mode) .calendar-day.closed .day-report,.order-plan:not(.manager-mode) .calendar-day.closed small{color:#833d3d}
.status-filters{display:flex;align-items:end;gap:12px;flex-wrap:wrap}.status-filters .scope-select{min-width:145px;flex:0 1 190px}.status-filters select{min-width:0;width:100%}@media(max-width:520px){.status-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.status-filters .scope-select{min-width:0}}.calendar-target-link{display:inline-flex;margin:12px 0;padding:10px 14px;min-height:44px;border:1px solid #cfe0d9;border-radius:10px;color:#087b75;font-weight:700;align-items:center;text-decoration:none}
.order-plan .calendar-day.recorded:not(.selected){background:#d9f4e1;border-color:#57b579;color:#165636}.order-plan .calendar-day.recorded:not(.selected) .day-state,.order-plan .calendar-day.recorded:not(.selected) .day-report{color:#17643e;font-weight:800}.order-plan .calendar-day.recorded.selected{border-color:#16804a}.calendar-day.recorded .day-report i{background:#138345}
</style>
