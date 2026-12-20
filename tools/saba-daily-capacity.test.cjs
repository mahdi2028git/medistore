const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'saba-production-planner.html'),'utf8');
const code=source.split('// DAILY_CAPACITY_ENGINE_START')[1].split('// DAILY_CAPACITY_ENGINE_END')[0];
const calculate=vm.runInNewContext(code+'\nsabaDailyPlan');
const ops=['cut','straight','zig','tape','elastic','assembly','qc','pack'];
const person=(id,days=2)=>({id,days});
const order=(id,product,qty,cut=0,workshop='1',route=['cut','zig','pack'],priority=2)=>({id,product,qty,cut,workshop,route,priority});
const skill=(op,members,rate,product='گان',workshop='1')=>({op,members,rate,product,workshop});
const plan=(orders,skills,people,days=2,machines={})=>calculate({days,orders,skills,people,ops,machines});
test('cut first, work flows to later shifts, no more than original demand',()=>{
 const r=plan([order('a','گان',100)],[skill('cut',['c'],200),skill('zig',['z'],200),skill('pack',['p'],200)],[person('c'),person('z'),person('p')]);
 assert.equal(r.summary[0].complete,100);assert.equal(r.summary[0].missing,0);
 assert.deepEqual(Array.from(r.tasks,x=>[x.day,x.shift,x.op]),[[1,'صبح','cut'],[1,'عصر','zig'],[2,'صبح','pack']]);
});
test('one multi-skilled person cannot work twice in a half-day, even across workshops',()=>{
 const orders=[order('a','گان',300,300,'1',['cut','pack']),order('b','شان',300,300,'2',['cut','pack'])];
 const r=plan(orders,[skill('pack',['p'],100,'گان','1'),skill('pack',['p'],100,'شان','2')],[person('p')]);
 assert.equal(r.summary.reduce((s,x)=>s+x.complete,0),200);
 assert.equal(new Set(r.tasks.map(t=>t.day+'|'+t.shift+'|'+t.people)).size,r.tasks.length);
 assert.equal(r.attendance[0].used,2);
});
test('team cut reserves every member and respects part-day attendance',()=>{
 const r=plan([order('a','گان',100,0,'1',['cut','pack'])],[skill('cut',['a','b'],200),skill('pack',['a'],200)],[person('a',1),person('b',.5)]);
 assert.equal(r.summary[0].complete,100);assert.equal(r.attendance.find(x=>x.id==='a').used,1);assert.equal(r.attendance.find(x=>x.id==='b').used,.5);
});
test('no packaging skill means no finished goods; missing is reported',()=>{
 const r=plan([order('a','گان',100,100,'1',['cut','pack'])],[],[person('a')]);
 assert.equal(r.summary[0].complete,0);assert.equal(r.summary[0].missing,100);assert.ok(r.warnings.length);
});
test('opening cut stock is capped by demand and cannot become finished stock without packing',()=>{
 const r=plan([order('a','گان',80,500,'1',['cut','pack'])],[skill('pack',['a'],200)],[person('a')]);
 assert.equal(r.summary[0].complete,80);assert.equal(r.summary[0].stages[0].made,0);
});
test('machine cap limits simultaneous assignments',()=>{
 const r=plan([order('a','گان',1000,1000,'1',['cut','pack'])],[skill('pack',['a'],100),skill('pack',['b'],100)],[person('a'),person('b')],2,{'1|pack':1});
 assert.equal(r.summary[0].complete,200);assert.equal(r.tasks.length,4);
});
test('invalid route and duplicate resource rate rejected',()=>{
 assert.throws(()=>plan([order('a','گان',100,0,'1',['zig','pack'])],[],[person('a')]));
 const s=skill('pack',['a'],100);assert.throws(()=>plan([order('a','گان',100,100,'1',['cut','pack'])],[s,s],[person('a')]));
});
test('no hidden second-based or percentage-based fields in new monthly screen',()=>{
 const monthly=source.split('// DAILY_CAPACITY_ENGINE_START')[1].split('</script>')[0];
 for(const id of ['psSec','psShare','mcShare','timezig','سهم پیشنهادی روز','ثانیه هر واحد'])assert.ok(!monthly.includes(id),id);
 assert.ok(monthly.includes('برش اسپان'));assert.ok(monthly.includes('تعداد سالم تولیدشده'));assert.ok(monthly.includes('روز حضور در ماه'));
});
