import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('historical order evidence is scoped, private, display-only and not counted as production',()=>{const api=read('server/api/planning/saba-order-evidence.js'),component=read('components/SabaHistoricalOrderEvidence.vue');assert.match(api,/await requireSabaPlanningManager/);assert.match(api,/WHERE workshop=\? AND order_date>=\?/);assert.match(api,/productionEffect:false/);assert.doesNotMatch(api,/INSERT|UPDATE|DELETE/);assert.match(component,/نه تولید انجام‌شده/);assert.match(read('components/SabaOrderPlan.vue'),/<SabaHistoricalOrderEvidence v-if="!publicSnapshot/);assert.match(read('components/SabaCommercialPlan.vue'),/<SabaHistoricalOrderEvidence/)})
