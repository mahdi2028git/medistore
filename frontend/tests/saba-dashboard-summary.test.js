import test from 'node:test'
import assert from 'node:assert/strict'
import {capacityDashboardRows} from '../shared/saba-dashboard-summary.mjs'
import {readFileSync} from 'node:fs'
test('dashboard preserves units, historical half means, and matched actuals without inferred zeros',()=>{
 const rows=capacityDashboardRows([{code:'1',unit:'ست',stage:'set',days:[{date:'1405/08/01',quantity:100},{date:'1405/09/01',quantity:200},{date:'1405/10/01',quantity:30}]},{code:'2',unit:'ست',stage:'set',days:[{date:'1405/10/01',quantity:20}]},{code:'3',unit:'عدد',stage:'intermediate',days:[{date:'1405/10/01',quantity:999}]}],[{code:'1',unit:'ست',quantity:500}], '1405/10')
 assert.deepEqual(rows[0],{unit:'ست',actual:50,actualDays:1,matchedActual:30,target:500,targetProducts:1,historyDays:2,minimum:100,maximum:200})
 assert.equal(rows[1].actual,null);assert.equal(rows[1].target,null)
})
test('dashboard API is read-only and independently manager guarded',()=>{
 const source=readFileSync(new URL('../server/api/planning/saba-dashboard-summary.get.js',import.meta.url),'utf8')
 assert.match(source,/await requireSabaPlanningManager\(event\)/)
 assert.doesNotMatch(source,/\.(run|exec)\(/)
 const page=readFileSync(new URL('../pages/saba-management.vue',import.meta.url),'utf8')
 assert.match(page,/await \$fetch\('\/api\/planning\/saba-dashboard-summary',\{query:\{access:'1'\}/)
 assert.match(page,/onMounted\(loadScope\)/)
 assert.doesNotMatch(page,/await useRequestFetch\(/)
 assert.match(page,/SabaCapacityOverview v-else-if="navScope"/)
 const guard=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 assert.match(guard,/'\/dashboard\/saba-management'\].includes\(path\)/)
})
