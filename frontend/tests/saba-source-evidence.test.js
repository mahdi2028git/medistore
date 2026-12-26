import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('source evidence only manager, read-only exact filters, no production or stock mutations',()=>{const api=read('server/api/planning/saba-source-evidence.js'),page=read('pages/saba-source-evidence.vue');assert.match(api,/await requireSabaPlanningManager/);assert.match(api,/kind=\?/);assert.match(api,/record_date=\?/);assert.match(api,/productionEffect:false/);assert.doesNotMatch(api,/INSERT|UPDATE|DELETE/);assert.match(page,/نه فعال‌سازی/);assert.match(page,/موجودی آزاد نیست/);assert.match(read('server/middleware/saba-survey.js'),/\/dashboard\/saba-source-evidence/);assert.match(read('components/SabaOrderPlan.vue'),/production\/evidence\?kind=receipt/)})
