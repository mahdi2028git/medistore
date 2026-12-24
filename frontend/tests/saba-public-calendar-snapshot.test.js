import test from 'node:test'
import assert from 'node:assert/strict'
import {publicCalendarSnapshot} from '../shared/saba-public-calendar-snapshot.mjs'
import {readFileSync} from 'node:fs'
test('public snapshot contains only approved aggregate fields, no private source or product identifiers',()=>{
 assert.equal(publicCalendarSnapshot.asOf,'1405/09/29')
 assert.equal(publicCalendarSnapshot.rows.length,106)
 const ids=new Set()
 for(const row of publicCalendarSnapshot.rows){
  assert.deepEqual(Object.keys(row).sort(),['actualTotals','date','orderedModels','workshop'])
  assert.ok(['1','2'].includes(row.workshop)&&row.date<=publicCalendarSnapshot.asOf)
  const k=row.workshop+'|'+row.date;assert.ok(!ids.has(k));ids.add(k)
  assert.ok(row.orderedModels===null||Number.isSafeInteger(row.orderedModels)&&row.orderedModels>=0)
  for(const a of row.actualTotals){assert.deepEqual(Object.keys(a).sort(),['quantity','stage','unit']);assert.ok(Number.isFinite(a.quantity)&&a.quantity>=0)}
 }
 for(const m of publicCalendarSnapshot.months)assert.deepEqual(Object.keys(m).sort(),['month','producedModels','workshop'])
 const one=publicCalendarSnapshot.rows.find(r=>r.workshop==='1'&&r.date==='1405/09/01')
 assert.equal(one.orderedModels,4);assert.deepEqual(one.actualTotals,[{stage:'cut',unit:'عدد',quantity:10806},{stage:'set',unit:'ست',quantity:1400}])
 assert.equal(publicCalendarSnapshot.months.find(m=>m.workshop==='1'&&m.month==='1405/09').producedModels,36)
 assert.ok(!publicCalendarSnapshot.rows.some(r=>r.date.startsWith('1405/10')))
})
test('public fallback shows aggregate day and period totals without private data fetch',()=>{
 const s=readFileSync(new URL('../components/SabaPublicProductionCalendar.vue',import.meta.url),'utf8')
 assert.ok(s.includes('publicCalendarSnapshot'));assert.ok(s.includes('dayTotals'));assert.ok(s.includes('periodTotals'));assert.ok(s.includes('وضعیت بر اساس'))
 assert.doesNotMatch(s,/\$fetch|\/api\/admin|localStorage/)
 assert.ok(s.includes('گزارش‌های جدید در این نما هنوز دریافت نشده‌اند'))
})
