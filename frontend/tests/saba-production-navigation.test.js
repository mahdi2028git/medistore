import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('production and survey hubs keep Google reporting link, hide duplicate daily report links',()=>{
  const plan=source('components/SabaOrderPlan.vue')
  assert.ok(plan.includes('/surveys?workshop='))
  assert.ok(!plan.includes('/dashboard/saba-daily-report'))
  const page=source('pages/production.vue')
  assert.ok(!page.includes('فرم روزانه قبلی'))
  assert.ok(!page.includes('ورود به برنامه خصوصی تولید'))
  const monthly=source('components/SabaMonthly.vue')
  assert.ok(monthly.includes(`v-if="standalone" :disabled="!scope" @click="begin()"`))
  assert.ok(page.includes(':standalone="true"'))
  assert.ok(page.includes("@back=\"view='planner'\""))
  const surveys=source('pages/surveys.vue')
  assert.ok(surveys.includes('shownGoogleLinks'))
  assert.ok(!surveys.includes('/dashboard/saba-daily-report'))
})

test('live refresh belongs to the lower station report section, never the top hero',()=>{const plan=source('components/SabaOrderPlan.vue'),stage=plan.indexOf('<section v-if="!settingsMode" class="stage-details">'),button=plan.indexOf('به‌روزرسانی داده واقعی');assert.ok(stage>0&&button>stage);assert.equal(plan.split('به‌روزرسانی داده واقعی').length,2);assert.ok(plan.slice(stage,button).includes(':disabled="busy" @click="load()"'))})

test('selected day presents three production stages and registered raw cut without equating units',()=>{const plan=source('components/SabaOrderPlan.vue'),selected=plan.slice(plan.indexOf('<section v-if="!settingsMode" class="selected-day"'),plan.indexOf('<section v-if="!settingsMode&&activePeriod"'));assert.ok(selected.includes('هدف روز'));assert.ok(selected.includes('تعداد ثبت‌شده'));assert.ok(selected.includes('selectedNumber(m.cutTarget.total)'));assert.ok(selected.includes('selectedRawCuts.length'));assert.ok(selected.includes('f(r.quantity)'));assert.ok(selected.includes('معادل محصول آماده یا ست نیست'));assert.ok(selected.includes('ثبت نشده'));assert.ok(selected.includes('class="cut-title">محصولات تولیدی'));assert.ok(selected.includes('class="daily-stage cut-stage"'));assert.ok(selected.includes('<h4>برش</h4>'));assert.ok(selected.includes('daily-stage-cards'));assert.ok(plan.includes("label:'محصول نیمه‌ساخته',key:'intermediate'"));assert.ok(plan.includes("label:'ست',key:'set',unit:'ست'")&&!plan.includes("label:unit==='ست'?'ست':'محصول تکی'"));assert.ok(selected.includes('<summary>دیدن جزئیات</summary>'));assert.ok(selected.includes('visible.filter(x=>x.unit===m.unit)'));assert.ok(plan.indexOf('<details v-if="!readOnly" class="settings"')>plan.indexOf('<section v-if="!settingsMode" class="stage-details">'))})

test('standalone production cannot render legacy wizard or manager controls',()=>{const monthly=source('components/SabaMonthly.vue'),plan=source('components/SabaOrderPlan.vue'),manager=source('pages/saba-production-settings.vue');assert.ok(monthly.includes('v-if="advanced&&!standalone"'));assert.ok(monthly.includes('v-if="standalone||!advanced"'));assert.ok(monthly.includes('v-if="!standalone&&advanced&&step===5"'));assert.ok(monthly.includes(':read-only="readOnly"'));assert.ok(plan.includes('v-if="!readOnly" class="settings"'));assert.ok(plan.includes('v-if="!readOnly" class="add-box"'));assert.ok(manager.includes(':settings-mode="true"'));assert.ok(manager.includes('/dashboard/saba-production-settings'));assert.ok(plan.includes('کالاهای بدون برنامه'))})

test('month and selected decade use real stage headings, timeline and true working days',()=>{const plan=source('components/SabaOrderPlan.vue'),timeline=source('components/SabaProductionTimeline.vue');assert.ok(plan.includes('وضعیت ماه تا روز انتخابی'));assert.ok(plan.includes('وضعیت دهه '));assert.ok(plan.includes('[day.value,today,to].sort()[0]'));assert.ok(plan.includes('cutoff>=from?cutoff:null'));assert.ok(plan.includes("stage:'cut',label:'برش'"));assert.ok(plan.includes("stage:'intermediate',label:'محصول نیمه‌ساخته'"));assert.ok(plan.includes("stage:'set',label:'ست'"));assert.ok(plan.includes('وضعیت بر اساس'));assert.ok(plan.includes('<select v-model="statusScope"'));assert.ok(!plan.includes('@click="statusScope=o.key"'));assert.ok(plan.includes('m.targetElapsed.total'));assert.ok(plan.includes('m.target.total'));assert.ok(plan.includes('<span>روز کاری</span>'));assert.ok(!plan.includes('<span>روز کاری برنامه</span>'));assert.ok(plan.includes('دیدن جزئیات کالاهای تولیدشده'));assert.ok(plan.includes('روز انتخابی: <bdi dir="ltr">'));assert.ok(plan.includes('دهه اول: {{f(decadeDays[0])}} روز کاری'));assert.ok(plan.includes('report.value.calendar.all||[]'));assert.ok(plan.includes('هدف تعیین نشده'));assert.ok(plan.includes('/api/admin/saba-production-timeline'));assert.ok(timeline.includes('گزارش‌های تولید'));assert.ok(timeline.includes('سفارش‌های تولید'));assert.ok(timeline.includes('productionReports'))})

test('standalone month selector keeps numeric Jalali month direction isolated',()=>{const monthly=source('components/SabaMonthly.vue');assert.ok(monthly.includes('v-model="selectMonth" dir="ltr"'));assert.ok(monthly.includes('repeat(2,minmax(0,1fr))'))})

test('calendar model badge counts distinct ordered models, including stage codes, not receipt events',()=>{const plan=source('components/SabaOrderPlan.vue');assert.ok(plan.includes('calendarOrderModelCount(c.date)'));assert.ok(plan.includes('orders.map(r=>String(r.product_code))'));assert.ok(plan.includes('r.requested_quantity>0'));assert.ok(plan.includes('c.ordered.known?f(c.ordered.count):"—"'));assert.ok(plan.includes('محصول دارای سفارش'));assert.ok(!plan.includes('{{f(c.historicalEvents)}} رویداد سپیدار'))})

test('daily report CTA requires today, loaded official/company calendar and no closure',()=>{const p=source('components/SabaOrderPlan.vue');assert.ok(p.includes('day===today&&loaded&&!busy&&!error&&selectedCell?.knownCalendar&&!selectedCell?.closure'));assert.ok(p.includes('v-else-if="selectedCell?.closure">تعطیل'))})

test('declared 54 product denominator applies only to workshop one',()=>{const p=source('components/SabaOrderPlan.vue');assert.ok(p.includes("declared=!closedMonth&&String(props.shop)==='1',baseline=declared?54:eligible.size"));assert.ok(!p.includes('تعداد مدل‌های دارای سفارش از سفارش‌های واقعی محاسبه می‌شود'))})

test('workshop production UI hides technical source branding and event jargon',()=>{for(const p of ['components/SabaOrderPlan.vue','components/SabaProductionTimeline.vue','shared/saba-production-period-summary.mjs','shared/saba-order-plan.mjs'])assert.doesNotMatch(source(p),/سپیدار|رویداد/)})

test('unified production report view uses a single table; order detail is separate',()=>{const p=source('components/SabaProductionTimeline.vue');assert.equal(p.split('role="table"').length,2);assert.ok(p.includes('productionReports'));assert.ok(p.includes('class="orders"'));assert.ok(p.includes('نیازمند تطبیق؛ جمع نشده'))})

test('closed month uses distinct positive receipt models; open month only narrows with full confirmed plan',()=>{const p=source('components/SabaOrderPlan.vue');assert.ok(p.includes('closedMonth=month.value<today.slice(0,7)'));assert.ok(p.includes('filter(r=>r.receipt_quantity>0)'));assert.ok(p.includes('closedMonth?(produced.size||null)'));assert.ok(p.includes('plan.value.allocationsConfirmed===true&&planCodes.size>=baseline'));assert.ok(p.includes('مدل تولید ماه'));assert.ok(p.includes('margin-inline:-6px;padding:5px'));assert.ok(p.includes('سوابق ثبت‌شده تا'))})

test('closed historical days show actual cut and finished stage rows, never regenerated daily targets',()=>{const p=source('components/SabaOrderPlan.vue');assert.ok(p.includes('historicalDay.value?[]:calendarDayMetrics'));assert.ok(p.includes('selectedRawCutRecords=computed'));assert.ok(p.includes("add(r.product_code,r.product_name,r.source_unit,r.receipt_quantity,'رسید تولید')"));assert.ok(p.includes('cards.filter(card=>card.records.length>0).map(card=>({...card,targets:[]}))'));assert.ok(p.includes('v-if="!historicalDay||selectedRawCutRecords.length"'));assert.ok(p.includes('v-for="(r,i) in selectedRawCutRecords"'));assert.ok(p.includes('historicalDay?"—"'));assert.ok(p.includes('historicalDay?[]:c.metrics.filter'));assert.ok(!p.includes('طبق اعلام مدیریت'))})

test('workshop one sewn standalone final singles are classified as business semi-made, not lost or set',()=>{const p=source('components/SabaOrderPlan.vue');assert.ok(p.includes("if(String(props.shop)!=='1')return selectedIntermediateRecords.value"));assert.ok(p.includes("selectedFinalRecords.value.filter(r=>r.unit==='عدد'&&items.value.some"));assert.ok(p.includes('!sewn.some(s=>same(s,r))'));assert.ok(p.includes('records:selectedSemiRecords.value'));assert.ok(p.includes("records:selectedFinalRecords.value.filter(r=>r.unit==='ست')"))})
