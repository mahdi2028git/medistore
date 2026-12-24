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

test('live refresh belongs to the lower station report section, never the top hero',()=>{const plan=source('components/SabaOrderPlan.vue'),stage=plan.indexOf('<section class="stage-details">'),button=plan.indexOf('به‌روزرسانی داده واقعی');assert.ok(stage>0&&button>stage);assert.equal(plan.split('به‌روزرسانی داده واقعی').length,2);assert.ok(plan.slice(stage,button).includes(':disabled="busy" @click="load"'))})

test('selected day presents comparable cut target and recorded cut only, with missing shown as dash',()=>{const plan=source('components/SabaOrderPlan.vue'),selected=plan.slice(plan.indexOf('<section class="selected-day"'),plan.indexOf('<section v-if="monthMetrics.length"'));assert.ok(selected.includes('<span>هدف روز</span><b>{{selectedNumber(m.cutTarget.total)}}'));assert.ok(selected.includes('<span>تعداد برش ثبت‌شده</span><b>{{selectedNumber(m.cutActual.total)}}'));assert.equal(selected.split('class="metric-card').length,3);assert.ok(selected.includes('هنوز گزارش نداریم.'));assert.ok(selected.includes('class="cut-title">برش'));assert.ok(selected.includes('<summary>دیدن جزئیات</summary>'));assert.ok(selected.includes('visible.filter(x=>x.unit===m.unit)'));assert.ok(plan.indexOf('<details class="settings">')>plan.indexOf('<section class="stage-details">'));assert.ok(plan.includes("v===null||v===undefined?'—':f(v)"))})
