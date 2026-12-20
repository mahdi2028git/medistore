const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'saba-production-planner.html'), 'utf8');
const engine = source.split('// DAILY_CAPACITY_ENGINE_START')[1].split('// DAILY_CAPACITY_ENGINE_END')[0];
const {sabaDailyPlan: plan, sabaHistoryRates: rates, sabaOrderAdvice: advice,sabaFeedbackCalendar: remap} = vm.runInNewContext(engine+'\n({sabaDailyPlan,sabaHistoryRates,sabaOrderAdvice,sabaFeedbackCalendar})');
const p = 'گان جراح';
const mk = (day,qty,other={}) => ({date:'2026-12-'+String(day).padStart(2,'0'),workshop:'1',product:p,op:'pack',members:['p'],qty,status:'normal',...other});
const rate = {workshop:'1',product:p,op:'pack',members:['p'],rate:60};
test('dated production: seven newest complete exclusive observations; cross-workshop sharing, partial and future days excluded',()=>{
 const rows=Array.from({length:10},(_,i)=>mk(i+1,i+1));
 rows.push(mk(10,100,{members:['p','b'],workshop:'2'}),mk(11,900,{status:'blocked'}),mk(19,999));
 const r=rates(rows,[rate],'2026-12-12');
 assert.equal(r.rates.length,1);
 assert.equal(r.rates[0].observed,7);
 assert.equal(r.rates[0].rate,6); // days 3–9
});
test('confirmed full-day zeros disable the old rate; partial-only days preserve explicit fallback',()=>{
 assert.equal(rates([mk(1,0)],[rate],'2026-12-12').rates.length,0);
 assert.equal(rates([mk(1,0,{status:'blocked'})],[rate],'2026-12-12').rates[0].rate,60);
});
test('staffing report does not count a day-one absentee; more than one order refused',()=>{
 const a={days:2,people:[{id:'p',days:2}],ops:['cut','pack'],skills:[rate],orders:[{id:'s',qty:60,cut:60,route:['cut','pack'],workshop:'1',product:p}],absentFirstDay:['p']};
 const r=advice(a,plan);assert.equal(r.baseline.complete,60);assert.equal(r.baseline.finish,2);
 assert.ok(r.baseline.tasks.every(t=>t.day===2));assert.throws(()=>advice({...a,orders:[...a.orders,...a.orders]},plan));
});
test('every inline script parses and no automatic WIP/order allocation is introduced',()=>{
 for(const a of source.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(a[1]);
 assert.ok(source.includes('ddPdf'));assert.ok(!source.includes('sabaOpening('));assert.ok(!source.includes('ddRun'));
});

test('live calendar keeps half-day shutdowns and personnel holds; offset from real dates is correct',()=>{
 const x=remap({enabled:true,days:[17,19],closed:[32],personHolds:{p:{37:true}},shopHolds:{'1':{33:true}}},4,'1');
 assert.equal(x.days,2);assert.equal(x.daysInMonth.join(','),'17,19');assert.equal(x.closedSlots.join(','),'0');
 assert.equal(x.shopHolds['1'][1],true); assert.equal(x.personHolds.p[3],true);
 assert.throws(()=>remap({enabled:true,days:[]},2,'1'));
 assert.ok(source.includes('sabaProductCapacity')); assert.ok(source.includes('monthly-delivery-controls'));
});
