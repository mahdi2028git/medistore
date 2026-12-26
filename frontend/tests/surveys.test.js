import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
test('survey hub shows report history and separate native form links',()=>{
 const page=read('pages/surveys.vue')
 for(const q of ['workshop=1','workshop=2','monthly=1'])
  assert.ok(read('server/middleware/saba-survey.js').includes('/production/capacity-survey?'+q))
 assert.doesNotMatch(read('pages/dashboard.vue'),/sabaManagerGroups/);assert.match(read('pages/dashboard.vue'),/href="\/production"/)
 for(const file of ['shared/saba-manager-navigation.mjs','public/saba-planner-goods.mjs']){
  const menu=read(file)
  assert.ok(menu.includes('/production/reports')&&menu.includes('/production/capacity-survey?monthly=1'))
 }
 assert.ok(page.includes('context.surveyLinks')&&page.includes('shownWorkshops')&&page.includes('/api/planning/saba-report-history')&&page.includes('گزارش‌های ثبت‌شده'))
 assert.ok(page.includes("'/production/workshop-report?workshop='+shop"))
 assert.doesNotMatch(page,/shownGoogleLinks|publicWorkshopLinks|فرم گوگل/)
 assert.doesNotMatch(page,/ثبت گزارش روزانه در مدیتوس|SabaDailySend|ورود به پنل|دریافت برنامهٔ ماهانه|monthly=|saba-capacity-survey|saba-production-planner|script\.google|docs\.google/)
 assert.doesNotMatch(page,/localStorage|sessionStorage|<form|SabaWorkshopSummary/)
 assert.match(page,/r.canVoid/);assert.match(page,/r.canApprove/);assert.match(page,/type="checkbox" v-model="approveConfirm"/);assert.match(page,/confirmed:true/)
})
test('internal guide gates destinations and preserves form protection',()=>{
 const middleware=read('server/middleware/saba-survey.js')
 assert.match(middleware,/if\(await currentImedAdmin\(event\)\)\{\s*event.context.surveyLinks=/)
 for(const text of ["'/surveys'","'/dashboard/saba-capacity-survey'","'private, no-store'","await currentImedAdmin(event)","sendRedirect(event,'/dashboard',302)"])
  assert.ok(middleware.includes(text))
})
