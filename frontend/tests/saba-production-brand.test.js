import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const productionHeaders=["../pages/saba-management.vue","../pages/workshop-registration.vue","../components/SabaPublicProductionCalendar.vue","../pages/workshop-daily-report.vue","../components/SabaOrderPlan.vue","../components/SabaPublicReportCalendars.vue"]
const companyBrand=/توسعه[\s‌]+(?:تجهیز[\s‌]+)?صبا/u

test('production UI uses the neutral application brand, not a company header',()=>{
 for(const path of productionHeaders){
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  const template=source.slice(source.indexOf('<template>'))
  assert.doesNotMatch(template,companyBrand,path)
  assert.match(template,/>تولیدیار<\/\w+>/u,path)
 }
})

test('printed production plan is not company-branded',()=>{
 const source=readFileSync(new URL('../shared/saba-production-export.mjs',import.meta.url),'utf8')
 assert.doesNotMatch(source,companyBrand)
 assert.match(source,/<body><h1>برنامه تولید کارگاه/u)
})

test('reports hub uses a neutral title and does not render company logo or icon',()=>{
 const source=readFileSync(new URL('../pages/surveys.vue',import.meta.url),'utf8')
 assert.doesNotMatch(source,/saba-surveys-company-logo\.svg|saba-surveys\.svg|نشان شرکت صبا/u)
 assert.match(source,/<h1>گزارش‌های کارگاه‌ها<\/h1>/u)
 assert.match(source,/<section class="listing" aria-label="گزارش‌های ثبت‌شده">/u)
})
